/**
 * Table classes: every column is as wide as its content plus an equal share of the spare width, so
 * the gaps between columns are the same. (A normal table gives wide columns more of the spare width.)
 * Set `gridTemplateColumns` on the table, e.g. `repeat(5, auto)`.
 */
export const EQUAL_COLUMNS =
  "grid w-full min-w-max text-sm [&>*]:contents [&_tr]:col-span-full [&_tr]:grid [&_tr]:items-center [&_tr]:[grid-template-columns:subgrid]";
