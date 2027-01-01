import type { AdditionalCharge, AcademyFeeRecord, AcademyStudent } from "@/lib/studentManagementApi";

function sameId(a: unknown, b: unknown) {
  if (!a || !b) return false;
  const left = typeof a === "object" && a && "_id" in a ? (a as { _id: string })._id : a;
  const right = typeof b === "object" && b && "_id" in b ? (b as { _id: string })._id : b;
  return String(left) === String(right);
}

function includesId(list: unknown[] | undefined, value: unknown) {
  return Array.isArray(list) && list.some((id) => sameId(id, value));
}

/** Mirror of backend chargeApplies — whether a charge can be offered for this student/month. */
export function chargeAppliesToStudent(
  charge: AdditionalCharge,
  student: Pick<AcademyStudent, "_id" | "classId" | "sectionId"> | null | undefined,
  month: number
) {
  if (!charge || charge.status === "inactive" || !student) return false;
  if (charge.frequency === "selected_months") {
    const months = (charge.months || []).map(Number);
    if (!months.includes(Number(month))) return false;
  }
  if (charge.applicability === "students") {
    return includesId(charge.studentIds as unknown[], student._id);
  }
  if (charge.applicability === "class") {
    const classId =
      typeof student.classId === "object" && student.classId
        ? (student.classId as { _id?: string })._id || student.classId
        : student.classId;
    if (!includesId(charge.classIds as unknown[], classId)) return false;
    if (Array.isArray(charge.sectionIds) && charge.sectionIds.length) {
      const sectionId =
        typeof student.sectionId === "object" && student.sectionId
          ? (student.sectionId as { _id?: string })._id || student.sectionId
          : student.sectionId;
      return includesId(charge.sectionIds as unknown[], sectionId);
    }
    return true;
  }
  return true;
}

/** Charges that apply to at least one of the given fee months for this student. */
export function applicableChargesForFees(
  charges: AdditionalCharge[],
  student: AcademyStudent | null | undefined,
  fees: Pick<AcademyFeeRecord, "month" | "feeType">[]
) {
  const months = [...new Set(fees.map((f) => Number(f.month)).filter(Boolean))];
  return charges.filter(
    (charge) =>
      charge.status === "active" &&
      months.some((month) => chargeAppliesToStudent(charge, student, month))
  );
}

/**
 * Which charges start ticked in Record payment / Print challan / enrollment pay:
 * - charges never chosen for this student → every applicable charge (ticked by default);
 * - chosen before → the saved choice (the charge lines already on the vouchers).
 */
export function defaultTickedChargeIds(
  student: Pick<AcademyStudent, "chargesChosen"> | null | undefined,
  fees: AcademyFeeRecord[],
  applicable: AdditionalCharge[]
) {
  const applicableIds = applicable.map((c) => c._id);
  if (!student?.chargesChosen) return applicableIds;
  const onFees = new Set(fees.flatMap((fee) => chargeIdsOnFee(fee)));
  return applicableIds.filter((id) => onFees.has(id));
}

export type FeePreviewLine = {
  key: string;
  name: string;
  amount: number;
  kind: "tuition" | "admission" | "charge" | "other";
};

/**
 * Agreed fee part of a voucher: tuition + admission + the student's selected charges
 * (those come out of the agreed fee). Ad-hoc stationery lines are not included.
 */
export function baseFeeAmount(fee: AcademyFeeRecord) {
  const comps = fee.components || [];
  if (!comps.length) return Number(fee.amount) || 0;
  return comps
    .filter((line) => line.kind !== "charge" || Boolean(line.chargeId))
    .reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
}

/** Stationery / ad-hoc charge lines already on the voucher (no linked charge id). */
export function manualChargeAmount(fee: AcademyFeeRecord) {
  return (fee.components || [])
    .filter((line) => line.kind === "charge" && !line.chargeId)
    .reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
}

export function chargeIdsOnFee(fee: AcademyFeeRecord) {
  return (fee.components || [])
    .filter((line) => line.kind === "charge" && line.chargeId)
    .map((line) => String(line.chargeId));
}

/**
 * Voucher total while ticking charges. Selected charges are taken OUT of the agreed fee
 * (tuition shrinks), so ticking never changes the total: agreed fee + any ad-hoc stationery.
 */
export function feeAmountWithCharges(
  fee: AcademyFeeRecord,
  _student: AcademyStudent | null | undefined,
  _charges: AdditionalCharge[],
  _selectedChargeIds: string[]
) {
  return Math.round((baseFeeAmount(fee) + manualChargeAmount(fee)) * 100) / 100;
}

/**
 * Breakdown for pay/print UI: tuition, admission, stationery, then selected charges.
 * Falls back to a single line when the voucher has no components.
 */
export function feePreviewLines(
  fee: AcademyFeeRecord,
  student: AcademyStudent | null | undefined,
  charges: AdditionalCharge[],
  selectedChargeIds: string[]
): FeePreviewLine[] {
  const lines: FeePreviewLine[] = [];
  const comps = fee.components || [];
  const selected = new Set(selectedChargeIds.map(String));
  let chargePool = 0;

  if (comps.length) {
    for (const [index, line] of comps.entries()) {
      if (line.kind === "charge" && line.chargeId) {
        chargePool += Number(line.amount) || 0; // part of the agreed fee; re-split below
        continue;
      }
      const amount = Number(line.amount) || 0;
      if (amount <= 0) continue;
      const kind =
        line.kind === "tuition" || line.kind === "admission" || line.kind === "charge"
          ? line.kind
          : "other";
      lines.push({
        key: `${kind}-${index}`,
        name: line.name || (kind === "tuition" ? "Tuition" : kind === "admission" ? "Admission" : "Charge"),
        amount,
        kind,
      });
    }
  } else if (fee.feeType === "admission" && student) {
    // Legacy combined admission voucher — split using student fee profile when possible.
    const tuition = Math.max(
      0,
      (Number(student.monthlyFee) || 0) - (Number(student.monthlyFeeDiscount) || 0)
    );
    const admission = Math.max(
      0,
      (Number(student.admissionFee) || 0) - (Number(student.admissionFeeDiscount) || 0)
    );
    if (tuition > 0) {
      lines.push({ key: "tuition-split", name: "Tuition", amount: tuition, kind: "tuition" });
    }
    if (admission > 0) {
      lines.push({ key: "admission-split", name: "Admission", amount: admission, kind: "admission" });
    }
    if (!lines.length) {
      const amount = Number(fee.amount) || 0;
      if (amount > 0) {
        lines.push({ key: "admission-legacy", name: "Admission", amount, kind: "admission" });
      }
    }
  } else if (fee.feeType === "admission") {
    const amount = Number(fee.amount) || 0;
    if (amount > 0) {
      lines.push({ key: "admission-legacy", name: "Admission", amount, kind: "admission" });
    }
  } else if (fee.feeType === "stationery") {
    const amount = Number(fee.amount) || 0;
    if (amount > 0) {
      lines.push({ key: "stationery-record", name: "Stationery", amount, kind: "charge" });
    }
  } else {
    const amount = Number(fee.amount) || 0;
    if (amount > 0) {
      lines.push({ key: "tuition-legacy", name: "Tuition", amount, kind: "tuition" });
    }
  }

  // Selected charges come out of the agreed fee (tuition + charges already on the voucher);
  // what is left is tuition. A charge that no longer fits is skipped (tuition never < 0).
  if (fee.feeType !== "stationery") {
    let tuitionLine = lines.find((line) => line.kind === "tuition");
    if (!tuitionLine && chargePool > 0) {
      tuitionLine = { key: "tuition-agreed", name: "Tuition", amount: 0, kind: "tuition" };
      lines.push(tuitionLine);
    }
    if (tuitionLine) {
      let left = Math.round((tuitionLine.amount + chargePool) * 100) / 100;
      for (const charge of charges) {
        if (!selected.has(charge._id)) continue;
        if (!chargeAppliesToStudent(charge, student, fee.month)) continue;
        const amount = Number(charge.amount) || 0;
        if (amount <= 0 || amount > left + 0.009) continue;
        left = Math.round((left - amount) * 100) / 100;
        lines.push({ key: `charge-${charge._id}`, name: charge.name, amount, kind: "charge" });
      }
      tuitionLine.amount = left;
    }
  }

  // Display order: Admission → Tuition → Stationery → other charges (stable).
  const rank = (line: FeePreviewLine) => {
    if (line.kind === "admission") return 0;
    if (line.kind === "tuition") return 1;
    if (/^station[ae]r/i.test(line.name)) return 2;
    return 3;
  };
  return lines
    .filter((line) => line.amount > 0)
    .map((line, index) => ({ line, index }))
    .sort((a, b) => rank(a.line) - rank(b.line) || a.index - b.index)
    .map(({ line }) => line);
}
