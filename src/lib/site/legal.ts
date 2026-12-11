/**
 * Facts only the owner of Edity can supply. Every value starts empty. The terms and privacy
 * pages (and the footer) leave out any line whose value is empty, so nothing is ever shown as
 * a placeholder: fill a value in and its line appears.
 *
 * Both pages describe what the system does today (see edity_backend/docs/ARCHITECTURE.md).
 * They are a plain-language draft: a lawyer should read them before launch, and they must be
 * updated whenever what the system stores or sends elsewhere changes.
 */
export interface Legal {
  /** registered name of the person or company that runs Edity (the data controller under PDPA) */
  operator: string;
  /** registered or postal address of the operator */
  address: string;
  /** the address people write to about their data, their account or these documents */
  email: string;
  /** one more way to reach the operator, written as it should be read, e.g. "LINE @edity" */
  otherContact: string;
  /** the law the terms fall under, written out, e.g. "กฎหมายไทย" */
  governingLaw: string;
  /** the day both documents take effect, written out, e.g. "1 มกราคม 2570" */
  effectiveDate: string;
}

export const LEGAL: Legal = {
  operator: "",
  address: "",
  email: "",
  otherContact: "",
  governingLaw: "",
  effectiveDate: "",
};

export const filled = (v: string) => v.trim().length > 0;
