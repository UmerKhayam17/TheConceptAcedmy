import ClearFiltersButton from "@/components/modules/ClearFiltersButton";
import { useSavedFilter } from "@/hooks/useSavedFilter";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  fetchAcademyClasses,
  fetchConcessionCategories,
  fetchDiscountReport,
  type CollectionAdjustmentsReport,
  type DiscountReliefFilter,
  type DiscountReportRow,
} from "@/lib/studentManagementApi";
import PanelSearchBar from "@/components/modules/PanelSearchBar";
import ClassProgramSelect from "@/components/modules/ClassProgramSelect";
import { formatDate, formatPkr, MONTH_NAMES } from "./studentDisplayUtils";
import { DEFAULT_PAGE_SIZE } from "./PageSizeSelect";
import ListPagination from "./ListPagination";

const DISCOUNT_TYPE_LABELS: Record<DiscountReportRow["discountType"], string> = {
  monthly_only: "Monthly fee only",
  admission_only: "Admission fee only",
  both: "Both fees",
  legacy_combined: "Legacy combined",
  none: "None",
};

function signedPkr(n: number) {
  if (!n) return formatPkr(0);
  return `${n < 0 ? "−" : "+"} ${formatPkr(Math.abs(n))}`;
}

/** Discounts, partial months and fines given while collecting fees. */
function CollectionAdjustmentsSection({ report }: { report: CollectionAdjustmentsReport }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">Collection-time adjustments</h3>
        <p className="text-xs text-muted-foreground">
          Given in the Collect Fee window. The original fee is kept; these show what was changed, by whom and why.
          Class, search and date filters apply (date = when the adjustment was made).
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Adjustments</div>
          <div className="mt-1 font-display text-2xl font-bold text-primary">{report.count}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Total reduced</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-600">
            {formatPkr(report.totalReduced)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Total added (fines)</div>
          <div className="mt-1 font-display text-2xl font-bold text-destructive">
            {formatPkr(report.totalAdded)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Net change</div>
          <div className="mt-1 font-display text-2xl font-bold text-primary">{signedPkr(report.netChange)}</div>
        </Card>
      </div>

      {report.count > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left">
                  <th className="p-3 font-medium">Type</th>
                  <th className="p-3 font-medium">Count</th>
                  <th className="p-3 font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {report.byKind.map((row) => (
                  <tr key={row.kind} className="border-b last:border-0">
                    <td className="p-3 font-medium">{row.label}</td>
                    <td className="p-3">{row.count}</td>
                    <td className="p-3 tabular-nums">{signedPkr(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left">
                  <th className="p-3 font-medium">Given by</th>
                  <th className="p-3 font-medium">Count</th>
                  <th className="p-3 font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {report.byStaff.map((row) => (
                  <tr key={`${row.staffName}-${row.staffEmail}`} className="border-b last:border-0">
                    <td className="p-3">
                      <div className="font-medium">{row.staffName}</div>
                      {row.staffEmail ? (
                        <div className="text-xs text-muted-foreground">{row.staffEmail}</div>
                      ) : null}
                    </td>
                    <td className="p-3">{row.count}</td>
                    <td className="p-3 tabular-nums">{signedPkr(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {report.count === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">No adjustments given while collecting fees yet.</p>
      ) : (
        <div className="max-h-[32rem] overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted">
              <tr className="border-b text-left">
                <th className="p-3 font-medium">Date</th>
                <th className="p-3 font-medium">Student</th>
                <th className="p-3 font-medium">Fee month</th>
                <th className="p-3 font-medium">Type &amp; reason</th>
                <th className="p-3 text-right font-medium">Original</th>
                <th className="p-3 text-right font-medium">Adjustment</th>
                <th className="p-3 text-right font-medium">Final</th>
                <th className="p-3 font-medium">Given by</th>
              </tr>
            </thead>
            <tbody>
              {report.items.map((row) => (
                <tr key={row.feeRecordId} className="border-b align-top last:border-0">
                  <td className="whitespace-nowrap p-3">{row.at ? formatDate(row.at) : "—"}</td>
                  <td className="p-3">
                    <div className="font-medium">{row.studentName}</div>
                    <div className="text-xs text-muted-foreground">
                      {[row.studentCode, row.className].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  <td className="whitespace-nowrap p-3">
                    {row.feeType === "admission"
                      ? "Admission"
                      : `${MONTH_NAMES[(row.month || 1) - 1]} ${row.year}`}
                  </td>
                  <td className="p-3">
                    <div className="font-medium">{row.kindLabel}</div>
                    {row.reason ? <div className="text-xs text-muted-foreground">{row.reason}</div> : null}
                  </td>
                  <td className="p-3 text-right tabular-nums">{formatPkr(row.originalAmount)}</td>
                  <td
                    className={`p-3 text-right font-medium tabular-nums ${
                      row.adjustmentAmount < 0 ? "text-emerald-600" : "text-destructive"
                    }`}
                  >
                    {signedPkr(row.adjustmentAmount)}
                  </td>
                  <td className="p-3 text-right font-semibold tabular-nums">{formatPkr(row.finalAmount)}</td>
                  <td className="p-3">{row.by?.name || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function AcademyDiscountReport() {
  const [search, setSearch] = useSavedFilter("discount-report", "search", "");
  const [classId, setClassId] = useSavedFilter("discount-report", "classId", "");
  const [reliefType, setReliefType] = useSavedFilter<DiscountReliefFilter>("discount-report", "reliefType", "");
  const [category, setCategory] = useSavedFilter("discount-report", "category", "");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const { data: classes = [] } = useQuery({
    queryKey: ["academy-classes-discount-report"],
    queryFn: () => fetchAcademyClasses(),
    retry: false,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["concession-categories"],
    queryFn: fetchConcessionCategories,
    retry: false,
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["academy-discount-report", page, pageSize, classId, search, reliefType, category],
    queryFn: () =>
      fetchDiscountReport({
        page,
        limit: pageSize,
        classId: classId || undefined,
        search: search.trim() || undefined,
        reliefType: reliefType || undefined,
        concessionCategory: reliefType === "concession" && category ? category : undefined,
      }),
    retry: false,
  });

  const summary = data?.summary;
  const items = data?.items ?? [];
  const pagination = data?.pagination;

  const staffRows = useMemo(() => summary?.byStaff ?? [], [summary?.byStaff]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-semibold">Fee discount report</h2>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
        <PanelSearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search student name, ID, phone…"
          className="max-w-md flex-1"
        />
        <div className="w-full min-w-0 space-y-1 sm:w-auto sm:min-w-[16.5rem]">
          <ClassProgramSelect
            id="discount-class-filter"
            className="w-full"
            value={classId}
            onChange={(v) => {
              setClassId(v);
              setPage(1);
            }}
            classes={classes}
            allowAll
          />
        </div>
        <div className="w-full sm:w-auto space-y-1">
          <Label htmlFor="discount-relief-filter" className="sr-only">
            Relief type
          </Label>
          <select
            id="discount-relief-filter"
            className="h-10 w-full sm:w-44 rounded-md border border-input bg-background px-3 text-sm"
            value={reliefType}
            onChange={(e) => {
              setReliefType(e.target.value as DiscountReliefFilter);
              setCategory("");
              setPage(1);
            }}
          >
            <option value="">All Relief Types</option>
            <option value="concession">Concession</option>
            <option value="exemption">Exemption</option>
            <option value="legacy">Legacy Discount</option>
            <option value="none">No Tuition Relief</option>
          </select>
        </div>
        {reliefType === "concession" ? (
          <div className="w-full sm:w-auto space-y-1">
            <Label htmlFor="discount-category-filter" className="sr-only">
              Concession category
            </Label>
            <select
              id="discount-category-filter"
              className="h-10 w-full sm:w-52 rounded-md border border-input bg-background px-3 text-sm"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c._id} value={c.key}>
                  {c.name} ({Number(c.discountPercent) || 0}%){c.isActive ? "" : " — inactive"}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <ClearFiltersButton scope="discount-report" onCleared={() => setPage(1)} />
      </div>

      {summary ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">Students with discount</div>
              <div className="font-display text-2xl font-bold text-primary mt-1">{summary.studentCount}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">Monthly fee discounts</div>
              <div className="font-display text-2xl font-bold text-primary mt-1">
                {formatPkr(summary.totalMonthlyDiscount)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">Admission fee discounts</div>
              <div className="font-display text-2xl font-bold text-primary mt-1">
                {formatPkr(summary.totalAdmissionDiscount)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-muted-foreground">Total discounts</div>
              <div className="font-display text-2xl font-bold text-accent mt-1">
                {formatPkr(summary.totalDiscount)}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <Card className="p-3">
              <span className="text-muted-foreground">Monthly only</span>
              <p className="font-semibold">{summary.monthlyOnlyCount}</p>
            </Card>
            <Card className="p-3">
              <span className="text-muted-foreground">Admission only</span>
              <p className="font-semibold">{summary.admissionOnlyCount}</p>
            </Card>
            <Card className="p-3">
              <span className="text-muted-foreground">Both fees</span>
              <p className="font-semibold">{summary.bothCount}</p>
            </Card>
            <Card className="p-3">
              <span className="text-muted-foreground">Legacy combined</span>
              <p className="font-semibold">{summary.legacyCount}</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <Card className="p-3">
              <span className="text-muted-foreground">Concessions</span>
              <p className="font-semibold">
                {summary.concessionCount ?? 0} students · {formatPkr(summary.totalConcessionAmount ?? 0)} / month
              </p>
            </Card>
            <Card className="p-3">
              <span className="text-muted-foreground">Exemptions</span>
              <p className="font-semibold">
                {summary.exemptionCount ?? 0} students · {formatPkr(summary.totalExemptionAmount ?? 0)} / month
              </p>
            </Card>
            <Card className="p-3">
              <span className="text-muted-foreground">Legacy discounts (no category)</span>
              <p className="font-semibold">
                {summary.legacyReliefCount ?? 0} students · {formatPkr(summary.totalLegacyReliefAmount ?? 0)} / month
              </p>
            </Card>
          </div>
        </>
      ) : null}

      {(summary?.byCategory?.length ?? 0) > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Concessions by category</h3>
          <div className="rounded-lg border overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left">
                  <th className="p-3 font-medium">Category</th>
                  <th className="p-3 font-medium">Students</th>
                  <th className="p-3 font-medium">Tuition relief / month</th>
                </tr>
              </thead>
              <tbody>
                {summary!.byCategory!.map((row) => (
                  <tr key={row.concessionCategory || "none"} className="border-b last:border-0">
                    <td className="p-3 font-medium">{row.name}</td>
                    <td className="p-3">{row.studentCount}</td>
                    <td className="p-3">{formatPkr(row.monthlyAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {staffRows.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Discounts by staff</h3>
          <div className="rounded-lg border overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left">
                  <th className="p-3 font-medium">Staff</th>
                  <th className="p-3 font-medium">Students</th>
                  <th className="p-3 font-medium">Monthly</th>
                  <th className="p-3 font-medium">Admission</th>
                  <th className="p-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {staffRows.map((row) => (
                  <tr key={row.staffId ?? row.staffName} className="border-b last:border-0">
                    <td className="p-3">
                      <div className="font-medium">{row.staffName}</div>
                      {row.staffEmail ? (
                        <div className="text-xs text-muted-foreground">{row.staffEmail}</div>
                      ) : null}
                    </td>
                    <td className="p-3">{row.studentCount}</td>
                    <td className="p-3">{formatPkr(row.monthlyDiscount)}</td>
                    <td className="p-3">{formatPkr(row.admissionDiscount)}</td>
                    <td className="p-3 font-semibold">{formatPkr(row.totalDiscount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {summary?.collectionAdjustments ? (
        <CollectionAdjustmentsSection report={summary.collectionAdjustments} />
      ) : null}

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Student discount details</h3>
        {isLoading ? (
          <p className="text-sm text-muted-foreground py-4">Loading discount report…</p>
        ) : isError ? (
          <p className="text-sm text-muted-foreground py-4">
            Discount report unavailable. You may need fee report permissions.
          </p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">No discounts recorded yet.</p>
        ) : (
          <>
            <div className="rounded-lg border overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left">
                    <th className="p-3 font-medium">Student</th>
                    <th className="p-3 font-medium">Class</th>
                    <th className="p-3 font-medium">Type</th>
                    <th className="p-3 font-medium">Relief</th>
                    <th className="p-3 font-medium">Monthly</th>
                    <th className="p-3 font-medium">Admission</th>
                    <th className="p-3 font-medium">Total</th>
                    <th className="p-3 font-medium">Granted by</th>
                    <th className="p-3 font-medium">Enrolled</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row._id} className="border-b last:border-0">
                      <td className="p-3">
                        <div className="font-medium">{row.studentName}</div>
                        <div className="text-xs text-muted-foreground">{row.studentId}</div>
                      </td>
                      <td className="p-3">{row.className || "—"}</td>
                      <td className="p-3">{DISCOUNT_TYPE_LABELS[row.discountType]}</td>
                      <td className="p-3">
                        {row.reliefTypeLabel ? (
                          <>
                            <div className="font-medium">{row.reliefTypeLabel}</div>
                            <div className="text-xs text-muted-foreground">
                              {row.feeReliefType === "exemption"
                                ? row.exemptionRemarks || "—"
                                : row.feeReliefType === "legacy"
                                  ? row.indicativePercent
                                    ? `\u2248${row.indicativePercent}% (indicative)`
                                    : "Old discount"
                                  : row.concessionCategoryName
                                  ? `${row.concessionCategoryName}${row.concessionPercent ? ` (${row.concessionPercent}%)` : ""}`
                                  : "No category"}
                            </div>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-3">{formatPkr(row.monthlyFeeDiscount)}</td>
                      <td className="p-3">{formatPkr(row.admissionFeeDiscount)}</td>
                      <td className="p-3 font-semibold">{formatPkr(row.totalDiscount)}</td>
                      <td className="p-3">{row.grantedBy?.name || "—"}</td>
                      <td className="p-3">{formatDate(row.enrolledAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagination ? (
              <ListPagination
                attached={false}
                page={page}
                totalPages={pagination.pages}
                total={pagination.total}
                pageSize={pageSize}
                onPageSizeChange={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
                onPageChange={setPage}
                noun="students"
              />
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
