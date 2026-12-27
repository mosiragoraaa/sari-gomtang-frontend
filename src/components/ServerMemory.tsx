import { useEffect, useMemo, useRef, useState } from "react";
import { Art, Button, Stamp } from "./UI";
import { generateAiMemory } from "../services/ai";
import { categoryLabels, seoulToday, server } from "../services/server";
import type { ServerDiary } from "../services/server";

type Props = {
  humanId: string;
  humanName: string;
  userId: string;
  preferredDiary?: ServerDiary;
  onRename: () => void;
  onOpenDiary: (diary: ServerDiary) => void;
};

function storageList(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch { return []; }
}

function dateOffset(offset: number): string {
  const today = seoulToday();
  const [year, month, day] = today.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day - offset));
  return [
    value.getUTCFullYear(),
    String(value.getUTCMonth() + 1).padStart(2, "0"),
    String(value.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

async function listDay(date: string): Promise<ServerDiary[]> {
  const result: ServerDiary[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await server.diaries(date, cursor ?? undefined);
    result.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && result.length < 300);
  return result;
}

// Backend currently exposes one date per diary-list request. Load small,
// bounded day batches; never pretend the API identifies a diary's bear generation.
async function loadDays(startOffset: number, count: number): Promise<ServerDiary[]> {
  const result: ServerDiary[] = [];
  for (let offset = startOffset; offset < startOffset + count; offset += 6) {
    const dates = Array.from({ length: Math.min(6, startOffset + count - offset) },
      (_, i) => dateOffset(offset + i));
    const pages = await Promise.all(dates.map(listDay));
    result.push(...pages.flat());
  }
  return result;
}

function labelFor(diary: ServerDiary) {
  return diary.diaryDate.slice(5).replace("-", "/") + " · " + categoryLabels[diary.category];
}

export function ServerMemory({ humanId, humanName, userId, preferredDiary, onRename, onOpenDiary }: Props) {
  const excludeKey = "harugom-memory-excluded:" + userId + ":" + humanId;
  const enabledKey = "harugom-memory-enabled:" + userId;
  const [diaries, setDiaries] = useState<ServerDiary[]>([]);
  const [excluded, setExcluded] = useState<string[]>(() => storageList(excludeKey));
  const [enabled, setEnabled] = useState(() => localStorage.getItem(enabledKey) !== "false");
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [daysScanned, setDaysScanned] = useState(30);
  const [currentId, setCurrentId] = useState("");
  const [story, setStory] = useState("");
  const [storyError, setStoryError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [retry, setRetry] = useState(0);
  const [manage, setManage] = useState(false);
  const generationRef = useRef(0);
  const loadingRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    setDiaries([]);
    setExcluded(storageList(excludeKey));
    setEnabled(localStorage.getItem(enabledKey) !== "false");
    setDaysScanned(30);
    setCurrentId("");
    setStory("");
    void loadDays(0, 30)
      .then((items) => {
        if (active) {
          const unique = new Map(items.map((item) => [item.id, item]));
          if (preferredDiary) unique.set(preferredDiary.id, preferredDiary);
          setDiaries([...unique.values()].sort((a, b) =>
            b.diaryDate.localeCompare(a.diaryDate)));
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setLoadError("일기를 불러오지 못했어요. 서버 연결을 확인한 후 다시 들어와 주세요.");
          setLoading(false);
        }
      });
    return () => { active = false; generationRef.current += 1; };
  }, [excludeKey, enabledKey, preferredDiary?.id]);

  const allowed = useMemo(() => diaries.filter((item) => !excluded.includes(item.id)), [diaries, excluded]);
  const activeDiary = allowed.find((item) => item.id === currentId)
    ?? (preferredDiary && allowed.find((item) => item.id === preferredDiary.id))
    ?? allowed[0];

  useEffect(() => {
    const serial = ++generationRef.current;
    if (loading || !enabled || !activeDiary || !userId) {
      setStory("");
      setGenerating(false);
      return;
    }
    const diary = activeDiary;
    const controller = new AbortController();
    setStory("");
    setStoryError("");
    setGenerating(true);
    void generateAiMemory({
      id: diary.id,
      date: diary.diaryDate,
      category: categoryLabels[diary.category],
      content: diary.content,
    }, humanName, controller.signal).then((text) => {
      if (serial === generationRef.current) setStory(text);
    }).catch((error: unknown) => {
      if (serial !== generationRef.current || controller.signal.aborted) return;
      setStoryError(error instanceof Error ? error.message : "기억을 생성하지 못했어요.");
    }).finally(() => {
      if (serial === generationRef.current) setGenerating(false);
    });
    return () => { controller.abort(); };
  }, [loading, enabled, activeDiary?.id, activeDiary?.content, humanName, userId, retry]);

  function toggleDiary(diaryId: string) {
    const next = excluded.includes(diaryId)
      ? excluded.filter((id) => id !== diaryId)
      : [...excluded, diaryId];
    localStorage.setItem(excludeKey, JSON.stringify(next));
    setExcluded(next);
    setStory("");
    setStoryError("");
  }

  function toggleEnabled(value: boolean) {
    localStorage.setItem(enabledKey, String(value));
    setEnabled(value);
    setStory("");
    setStoryError("");
  }

  function nextStory() {
    if (!allowed.length) return;
    const at = allowed.findIndex((item) => item.id === activeDiary?.id);
    const next = allowed[(at + 1) % allowed.length];
    if (next.id === activeDiary?.id) setRetry((value) => value + 1);
    else setCurrentId(next.id);
  }

  async function loadOlder() {
    if (loading || loadingRef.current || daysScanned >= 365) return;
    loadingRef.current = true;
    setLoadingOlder(true);
    setLoadError("");
    const start = daysScanned;
    const count = Math.min(30, 365 - start);
    try {
      const older = await loadDays(start, count);
      setDiaries((previous) => {
        const seen = new Map(previous.map((item) => [item.id, item]));
        for (const item of older) seen.set(item.id, item);
        return [...seen.values()].sort((a, b) => b.diaryDate.localeCompare(a.diaryDate));
      });
      setDaysScanned(start + count);
    } catch {
      setLoadError("오래된 기록을 불러오지 못했어요. 다시 시도해 주세요.");
    } finally {
      loadingRef.current = false;
      setLoadingOlder(false);
    }
  }

  return (
    <>
      <div className="memory-character">
        <Art kind="human" height={194}/>
        <span>{humanName}과 다시 만나는 하루</span>
      </div>
      <button type="button" className="inline-arrow" onClick={onRename}>✎ 이 친구 이름 변경하기 ›</button>

      <div className="memory-story speech-story" aria-live="polite">
        <strong>✦ {humanName}의 이야기</strong>
        <p>{loading ? "함께했던 하루들을 찾아보고 있어요…"
          : !enabled ? "기억 회상이 꺼져 있어요. 아래에서 다시 켤 수 있어요."
          : generating ? "그날의 기록을 천천히 떠올리고 있어요…"
          : storyError || loadError || story ||
            (diaries.length === 0 ? "최근 기록을 찾지 못했어요. 이전 날짜의 기록을 불러올 수 있어요."
              : "기억에 포함된 일기가 없어요. 아래에서 사용할 기록을 선택해 주세요.")}</p>
      </div>
      {activeDiary && enabled && !loading && <button type="button" className="memory-source"
        onClick={() => onOpenDiary(activeDiary)}>↗ {activeDiary.diaryDate} 원본 일기 다시 읽기</button>}
      {storyError && <Button secondary onClick={() => setRetry((value) => value + 1)}>기억 생성 다시 시도하기</Button>}
      {!loading && enabled && allowed.length > 0 && <Button disabled={generating}
        onClick={nextStory}>✦ {allowed.length > 1 ? "다른 기억 들어보기" : "기억 다시 들어보기"}</Button>}

      <div className="memory-controls">
        <div className="setting-simple">
          <label htmlFor="server-memory-enabled">
            <span><strong>AI 기억 회상</strong><small>{enabled ? "사용 중" : "사용 안 함"}</small></span>
            <input type="checkbox" id="server-memory-enabled" checked={enabled}
              onChange={(event) => toggleEnabled(event.target.checked)} />
          </label>
        </div>
        <button className="inline-arrow" type="button" onClick={() => setManage((value) => !value)}>
          {manage ? "기억 목록 접기 ⌃" : "기억에 사용할 일기 관리 ›"} · {allowed.length}/{diaries.length}개
        </button>
        {manage && <div className="memory-permissions">
          {diaries.length ? diaries.map((diary) => (
            <label key={diary.id} className={"memory-permission " + (!excluded.includes(diary.id) ? "enabled" : "")}>
              <Stamp category={categoryLabels[diary.category]} size={36} />
              <span className="permission-content">
                <strong>{labelFor(diary)}</strong>
                <small>{diary.content.slice(0, 65)}{diary.content.length > 65 ? "…" : ""}</small>
              </span>
              <input type="checkbox" aria-label={diary.diaryDate + " 기억 회상 포함"}
                checked={!excluded.includes(diary.id)}
                onChange={() => toggleDiary(diary.id)} />
            </label>
          )) : <p className="muted-note">불러온 일기가 없어요.</p>}
        </div>}
        {daysScanned < 365 && <Button secondary disabled={loading || loadingOlder}
          onClick={() => void loadOlder()}>{loadingOlder ? "이전 기록 불러오는 중…" : "더 오래된 일기 30일 불러오기"}</Button>}
        {loadError && diaries.length > 0 && <p className="muted-note">{loadError}</p>}
        <p className="muted-note">
          캐릭터를 누르면 포함된 일기 중 한 편을 Gemini로 보내 회상합니다.
          기록을 제외하면 이후 회상에 사용되지 않지만 이전에 전송한 내용을 되돌리지는 못해요.
          제외 설정은 이 브라우저에 저장됩니다.
          현재 백엔드는 곰별 일기 목록을 제공하지 않아 최근 {daysScanned}일의 내 일기에서 선택해요.
        </p>
      </div>
    </>
  );
}
