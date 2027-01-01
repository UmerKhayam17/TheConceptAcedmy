import type { AcademyFeeRecord } from "@/lib/studentManagementApi";
import { localDateYmd } from "@/lib/localDate";
import { formatDate, formatPkr, MONTH_NAMES } from "./studentDisplayUtils";

/** Tuition / admission / charges split of a voucher (old vouchers without lines count as tuition). */
function paidFeeParts(fee: AcademyFeeRecord) {
  const lines = fee.components || [];
  if (!lines.length) {
    const amount = Number(fee.amount) || 0;
    return fee.feeType === "stationery"
      ? {
          tuition: 0,
          admission: 0,
          charges: amount,
          chargeNames: ["Stationery"],
        }
      : fee.feeType === "admission"
        ? {
            tuition: 0,
            admission: amount,
            charges: 0,
            chargeNames: [] as string[],
          }
        : {
            tuition: amount,
            admission: 0,
            charges: 0,
            chargeNames: [] as string[],
          };
  }
  const sum = (kind: string) =>
    lines
      .filter((l) => l.kind === kind)
      .reduce((t, l) => t + (Number(l.amount) || 0), 0);
  const chargeLines = lines.filter(
    (l) => l.kind === "charge" && (Number(l.amount) || 0) > 0,
  );
  return {
    tuition: sum("tuition"),
    admission: sum("admission"),
    charges: chargeLines.reduce((t, l) => t + (Number(l.amount) || 0), 0),
    chargeNames: chargeLines.map((l) => l.name).filter(Boolean),
  };
}

function periodLabel(r: AcademyFeeRecord) {
  if (r.feeType === "admission") return "Admission";
  return `${MONTH_NAMES[(r.month || 1) - 1]} ${r.year}`;
}

const received = (fee: AcademyFeeRecord) => Number(fee.paidAmount) || 0;

/** Paid vouchers: month, paid on, tuition, charges, total (Record payment and Advance fee). */
export function PaidFeesTable({ fees }: { fees: AcademyFeeRecord[] }) {
  return (
    <div className="m-3 max-h-64 overflow-auto rounded-md border">
      <table
        className="w-full min-w-[520px] border-collapse text-sm [&_td]:border [&_td]:border-border [&_th]:border [&_th]:border-border [&_tr>*:first-child]:border-l-0 [&_tr>*:last-child]:border-r-0 [&_th]:border-t-0 [&_tbody_tr:last-child_td]:border-b-0"
        aria-label="Previous paid fees"
      >
        <thead className="sticky top-0 z-[1] bg-muted/60 text-xs text-muted-foreground backdrop-blur">
          <tr className="text-left">
            <th className="px-4 py-2 font-medium">Month</th>
            <th className="px-3 py-2 font-medium">Paid on</th>
            <th className="px-3 py-2 text-right font-medium">Tuition</th>
            <th className="px-3 py-2 text-right font-medium">Charges</th>
            <th className="px-4 py-2 text-right font-medium">Total paid</th>
          </tr>
        </thead>
        <tbody>
          {fees.map((fee) => {
            const parts = paidFeeParts(fee);
            return (
              <tr key={fee._id} className="align-top hover:bg-muted/30">
                <td className="px-4 py-2.5">
                  <span className="font-medium">{periodLabel(fee)}</span>
                  {fee.paidInAdvance && (
                    <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">
                      Advance
                    </span>
                  )}
                  {fee.feeType === "stationery" && (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Stationery
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {fee.paidAt
                    ? formatDate(localDateYmd(new Date(fee.paidAt)))
                    : "—"}
                  {fee.paymentMethod && (
                    <span className="block text-xs capitalize text-muted-foreground">
                      {fee.paymentMethod.replace(/_/g, " ")}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {parts.tuition > 0 ? formatPkr(parts.tuition) : "—"}
                  {parts.admission > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      + Admission {formatPkr(parts.admission)}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {parts.charges > 0 ? formatPkr(parts.charges) : "—"}
                  {parts.chargeNames.length > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      {parts.chargeNames.join(", ")}
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-emerald-700">
                  {formatPkr(received(fee) || fee.amount)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
