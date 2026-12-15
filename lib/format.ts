const koreanDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric",
});
export const formatDate = (value: string) => koreanDate.format(new Date(value));
export const won = (value: number) => value.toLocaleString("ko-KR") + "원";
