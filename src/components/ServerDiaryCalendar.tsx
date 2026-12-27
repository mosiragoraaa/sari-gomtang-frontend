import { Button, Card, Stamp } from "./UI";
import type { ServerDiary } from "../services/server";
import { categoryLabels, seoulToday } from "../services/server";

type Props = {
  month: string;
  selectedDate: string;
  monthDiaries: ServerDiary[];
  selectedDiaries: ServerDiary[];
  loading: boolean;
  busy: boolean;
  error: string;
  cursor: string | null;
  onMonthChange: (month: string, firstDate: string) => void;
  onDateChange: (date: string) => void;
  onOpenDiary: (diary: ServerDiary) => void;
  onMore: () => void;
  onNewDiary: () => void;
};

// Calendar layout is shared with the polished local demo. The server's diary
// endpoint currently accepts one date at a time, so the parent fetches month
// markers in bounded batches; this component never invents diary stamps.
export function ServerDiaryCalendar({
  month, selectedDate, monthDiaries, selectedDiaries, loading, busy,
  error, cursor, onMonthChange, onDateChange, onOpenDiary, onMore, onNewDiary,
}: Props) {
  const [year, monthNumber] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const today = seoulToday();
  const nextMonth = (delta: number) => {
    const next = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
    const prefix = [next.getUTCFullYear(), String(next.getUTCMonth() + 1).padStart(2, "0")].join("-");
    onMonthChange(prefix, prefix + "-01");
  };

  return (
    <>
      <div className="calendar">
        <div className="calendar-head">
          <button type="button" aria-label="이전 달" disabled={busy} onClick={() => nextMonth(-1)}>‹</button>
          <strong>{year}년 {monthNumber}월</strong>
          <button type="button" aria-label="다음 달" disabled={busy || month >= today.slice(0, 7)}
            onClick={() => nextMonth(1)}>›</button>
        </div>
        <div className="calendar-grid">
          {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
            <span key={day} className="weekday">{day}</span>
          ))}
          {Array.from({ length: firstWeekday }, (_, index) => (
            <span key={"blank-" + index} aria-hidden="true" />
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const day = index + 1;
            const date = month + "-" + String(day).padStart(2, "0");
            const items = monthDiaries.filter((item) => item.diaryDate === date);
            return (
              <button type="button" key={date} disabled={busy || date > today}
                className={"day " + (items.length ? "recorded " : "") +
                  (date === today ? "today " : "") +
                  (date === selectedDate ? "chosen" : "")}
                aria-label={date + (items.length ? " 일기 " + items.length + "개" : "")}
                aria-pressed={date === selectedDate}
                onClick={() => onDateChange(date)}>
                <span>{day}</span>
                {items.length > 0 && <span className="calendar-stamps">
                  {items.slice(0, 2).map((item) => (
                    <Stamp key={item.id} category={categoryLabels[item.category]}
                      size={items.length > 1 ? 17 : 23} />
                  ))}
                  {items.length > 2 && <small>+{items.length - 2}</small>}
                </span>}
              </button>
            );
          })}
        </div>
      </div>
      {loading && <p className="muted-note" role="status">이달의 일기 도장을 불러오는 중…</p>}
      {error && <p className="muted-note" role="alert">{error}</p>}
      <div className="archive-head">
        <strong>{selectedDate.slice(5, 7)}월 {Number(selectedDate.slice(8))}일</strong>
        <span>{selectedDiaries.length ? selectedDiaries.length + "개의 일기" : "비어 있는 하루"}</span>
      </div>
      {selectedDiaries.length ? selectedDiaries.map((item) => (
        <Card key={item.id}
          title={categoryLabels[item.category] + " · 오늘의 기억"}
          onClick={() => { if (!busy) onOpenDiary(item); }}>
          {item.content.length > 75 ? item.content.slice(0, 75) + "…" : item.content}
        </Card>
      )) : !busy && (
        <div className="hint-pill">🌱 아직 이 날짜에 남긴 기록이 없어요.</div>
      )}
      {cursor && <Button secondary disabled={busy} onClick={onMore}>더 보기</Button>}
      <Button disabled={busy} onClick={onNewDiary}>✎ 오늘 일기 쓰기</Button>
    </>
  );
}
