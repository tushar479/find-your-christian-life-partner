export type MemberReportActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export const INITIAL_MEMBER_REPORT_ACTION_STATE: MemberReportActionState = {
  status: "idle",
  message: "",
};
