import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Art, Button, Card, FoodIcon, Growth, Heading, Stamp } from "./components/UI";
import { AuthForm, WelcomeScreen } from "./components/AuthUI";
import { GrowthScene } from "./components/GrowthScene";
import { ServerDiaryCalendar } from "./components/ServerDiaryCalendar";
import { ServerFamily } from "./components/ServerFamily";
import { ServerMemory } from "./components/ServerMemory";
import { ApiError } from "./services/api";
import { recommendAiCategory } from "./services/ai";
import type { Category } from "./services/demo";
import { categoryLabels, foodLabel, hasSession, seoulToday, server, stageLabels } from "./services/server";
import type { Bear, Profile, Reward, ServerCategory, ServerDiary } from "./services/server";

type Page = "intro" | "login" | "signup" | "home" | "diaries" | "write" | "category" |
  "reward" | "detail" | "edit" | "delete" | "food" | "growth" | "evolution" | "collection" | "settings" | "reminders" | "memory-settings" | "profile" | "data-privacy" | "bear-name" | "bear-rename" | "human-name" | "memory" | "qa-evolution" | "family" | "family-pick" | "family-egg";
const categories = Object.keys(categoryLabels) as ServerCategory[];
const serverCategoryByLabel = Object.fromEntries(
  Object.entries(categoryLabels).map(([key, label]) => [label, key]),
) as Record<Category, ServerCategory>;
const pageTitles: Record<Page, string> = {
  intro: "처음 만나는 하루곰", login: "로그인", signup: "회원가입", home: "우리 곰",
  diaries: "일기 보관함", write: "일기 쓰기", category: "오늘의 경험 선택", reward: "오늘의 기록을 남겼어요",
  detail: "일기 상세", edit: "일기 수정", delete: "일기 삭제", food: "먹이 가방", growth: "성장 단계",
  evolution: "인간으로 성장했어요!", collection: "캐릭터 도감", settings: "설정",
  reminders: "알림 설정", "memory-settings": "기억 회상 설정", "bear-name": "새로운 곰 이름 짓기", "bear-rename": "우리 곰 이름 짓기",
  memory: "기억 회상", "qa-evolution": "가상 진화 시연",
  profile: "내 프로필", "data-privacy": "일기와 개인정보",
  "human-name": "친구 이름 짓기", family: "우리 가족", "family-pick": "친구 초대", "family-egg": "특별한 알",
};
function upsert<T extends { id: string }>(items: T[], item: T) {
  return [...items.filter((old) => old.id !== item.id), item];
}
function readLocalNames(key: string): Record<string, string> {
  try {
    const candidate: unknown = JSON.parse(localStorage.getItem(key) || "{}");
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return {};
    return Object.fromEntries(
      Object.entries(candidate).filter(([id, name]) =>
        id.length > 0 && typeof name === "string" && name.trim().length > 0 &&
        name.trim().length <= 20
      ),
    ) as Record<string, string>;
  } catch { return {}; }
}
function errorMessage(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError || (error instanceof DOMException && error.name === "TimeoutError")) {
    return "서버에 연결하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.";
  }
  return error instanceof Error ? error.message : "오류가 발생했어요. 다시 시도해 주세요.";
}

export default function ServerApp() {
  const [page, setPage] = useState<Page>(hasSession() ? "home" : "intro");
  const [profile, setProfile] = useState<Profile>();
  const [nickname, setNickname] = useState("");
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [characters, setCharacters] = useState<Bear[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [diaries, setDiaries] = useState<ServerDiary[]>([]);
  const [date, setDate] = useState(seoulToday);
  const [calendarMonth, setCalendarMonth] = useState(() => seoulToday().slice(0, 7));
  const [monthDiaries, setMonthDiaries] = useState<ServerDiary[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState("");
  const calendarRequest = useRef(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [selectedDiary, setSelectedDiary] = useState<ServerDiary>();
  const [selectedFood, setSelectedFood] = useState("");
  const [feedConfirmOpen, setFeedConfirmOpen] = useState(false);
  const [feedingAnimation, setFeedingAnimation] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(() => localStorage.getItem("harugom-reminder-enabled") === "true");
  const [reminderTime, setReminderTime] = useState(() => {
    const time = localStorage.getItem("harugom-reminder-time") || "21:00";
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "21:00";
  });
  const [lastReward, setLastReward] = useState<Reward | null>(null);
  const [evolved, setEvolved] = useState<Bear>();
  const [newbornBearId, setNewbornBearId] = useState("");
  const [newbornName, setNewbornName] = useState("");
  const [bearNameDraft, setBearNameDraft] = useState("");
  const [humanNameDraft, setHumanNameDraft] = useState("");
  const [familyResidentIds, setFamilyResidentIds] = useState<string[]>([]);
  const [localBearNames, setLocalBearNames] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [category, setCategory] = useState<ServerCategory | null>(null);
  const [aiRecommended, setAiRecommended] = useState<ServerCategory | null>(null);
  const [memoryHumanId, setMemoryHumanId] = useState("");
  const [qaEvolved, setQaEvolved] = useState(false);
  const showQaTools = new URLSearchParams(window.location.search).get("demoTools") === "1";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const started = useRef(false);
  const diaryKeys = useRef(new Map<string, string>());
  const feedingKeys = useRef(new Map<string, string>());

  const bear = characters.find((item) => item.stage !== "HUMAN" && item.stage !== "EGG");
  const food = rewards.find((item) => item.id === selectedFood) ?? rewards[0];
  const humans = characters.filter((item) => item.stage === "HUMAN");
  const memoryHuman = humans.find((item) => item.id === memoryHumanId) ?? humans[humans.length - 1];
  const bearName = bear ? (localBearNames[bear.id] || "우리 곰") : "우리 곰";
  // Names remain local-only until the backend supports character naming.
  // Scope local names to the authenticated account, and migrate legacy names
  // only when they match character IDs returned by that user's backend.
  useEffect(() => {
    if (!profile?.userId) return;
    localStorage.setItem("harugom-server-bear-names:" + profile.userId,
      JSON.stringify(localBearNames));
  }, [profile?.userId, localBearNames]);
  useEffect(() => {
    if (!profile?.userId) { setFamilyResidentIds([]); return; }
    try {
      const raw: unknown = JSON.parse(localStorage.getItem("harugom-server-family:" + profile.userId) || "[]");
      setFamilyResidentIds(Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : []);
    } catch { setFamilyResidentIds([]); }
  }, [profile?.userId]);
  function inviteToFamily(id: string) {
    if (!profile?.userId || !humans.some((human) => human.id === id)) return;
    const next = [...new Set([...familyResidentIds, id])];
    setFamilyResidentIds(next);
    localStorage.setItem("harugom-server-family:" + profile.userId, JSON.stringify(next));
    go("family");
  }
  function openHumanMemory(id: string) {
    setMemoryHumanId(id);
    setSelectedDiary(undefined);

    go("memory");
  }
  useEffect(() => {
    localStorage.setItem("harugom-reminder-enabled", String(reminderEnabled));
    localStorage.setItem("harugom-reminder-time", reminderTime);
  }, [reminderEnabled, reminderTime]);

  function go(next: Page) {
    setPage(next);
    setError("");
    setMessage("");
    window.scrollTo(0, 0);
  }
  function clearAccount() {
    setProfile(undefined);
    setNickname("");
    setNicknameDraft("");
    setCharacters([]);
    setRewards([]);
    setDiaries([]);
    setMonthDiaries([]);
    setCalendarMonth(seoulToday().slice(0, 7));
    setCalendarLoading(false);
    setCalendarError("");
    calendarRequest.current += 1;
    setCursor(null);
    setSelectedDiary(undefined);
    setSelectedFood("");
    setFeedConfirmOpen(false);
    setFeedingAnimation(false);
    setLastReward(null);
    setEvolved(undefined);
    setNewbornBearId("");
    setNewbornName("");
    setBearNameDraft("");
    setHumanNameDraft("");
    setFamilyResidentIds([]);
    setLocalBearNames({});
    setDraft("");
    setEmail("");
    setPassword("");
    setCategory(null);
    setAiRecommended(null);
    setMemoryHumanId("");

    setQaEvolved(false);
    diaryKeys.current.clear();
    feedingKeys.current.clear();
  }

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    const hadSession = hasSession();
    try { await action(); }
    catch (cause) {
      if (hadSession && !hasSession()) {
        clearAccount();
        setPage("login");
      }
      setError(errorMessage(cause));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function refreshHome() {
    const [account, cast, inventory] = await Promise.all([
      server.me(), server.characters(), server.rewards(),
    ]);
    const scoped = readLocalNames("harugom-server-bear-names:" + account.userId);
    const legacy = readLocalNames("harugom-server-bear-names");
    const scopedNames: Record<string, string> = {};
    for (const character of cast.items) {
      const saved = scoped[character.id] ?? legacy[character.id];
      if (saved) scopedNames[character.id] = saved;
    }
    setLocalBearNames(scopedNames);
    setNickname(localStorage.getItem("harugom-server-nickname:" + account.userId) || "");
    setProfile(account);
    setCharacters(cast.items);
    setRewards(inventory.items);
  }
  useEffect(() => {
    if (!started.current && hasSession()) {
      started.current = true;
      void run(refreshHome);
    }
  }, []);

  function navigate(next: Page) {
    if (lock.current) return;
    if (next === "home" || next === "food" || next === "collection" || next === "family") {
      go(next);
      void run(refreshHome);
    } else if (next === "diaries") {
      go(next);
      void run(() => loadDay(date));
      void loadMonth(date.slice(0, 7));
    } else {
      go(next);
    }
  }
  async function loadDay(value: string, more?: string) {
    const result = await server.diaries(value, more);
    // On a date change the displayed date and rows move together on success.
    setDate(value);
    setDiaries((old) => more ? [...old, ...result.items] : result.items);
    setCursor(result.nextCursor);
  }
  async function loadMonth(month: string) {
    const request = ++calendarRequest.current;
    setCalendarMonth(month);
    setMonthDiaries([]);
    setCalendarLoading(true);
    setCalendarError("");
    // The current backend provides date-based diary listing, not a monthly
    // endpoint. Fetch date-by-date with bounded concurrency; never invent stamps.
    const [year, monthNumber] = month.split("-").map(Number);
    const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const dates = Array.from({ length: count }, (_, i) =>
      month + "-" + String(i + 1).padStart(2, "0")
    ).filter((day) => day <= seoulToday());
    const combined: ServerDiary[] = [];
    try {
      for (let i = 0; i < dates.length; i += 4) {
        if (request !== calendarRequest.current) return;
        const batch = await Promise.all(dates.slice(i, i + 4).map(async (day) => {
          const all: ServerDiary[] = [];
          let next: string | null | undefined;
          do {
            const page = await server.diaries(day, next ?? undefined);
            all.push(...page.items);
            next = page.nextCursor;
          } while (next && all.length < 300);
          return all;
        }));
        combined.push(...batch.flat());
      }
      if (request === calendarRequest.current) setMonthDiaries(combined);
    } catch {
      if (request === calendarRequest.current) {
        setCalendarError("이달의 일기 도장을 불러오지 못했어요. 날짜별 일기는 확인할 수 있어요.");
      }
    } finally {
      if (request === calendarRequest.current) setCalendarLoading(false);
    }
  }
  function changeCalendarMonth(month: string, firstDate: string) {
    if (lock.current) return;
    void loadMonth(month);
    void run(() => loadDay(firstDate));
  }
  function beginDiary() {
    diaryKeys.current.clear();
    setDraft("");
    setCategory(null);
    setAiRecommended(null);
    go("write");
  }
  function classifyDiary() {
    const content = draft.trim();
    if (!content || lock.current) return;
    void run(async () => {
      // This is the same real Gemini endpoint used by the deployed demo.
      const predicted = await recommendAiCategory(content);
      const mapped = serverCategoryByLabel[predicted];
      setCategory(mapped);
      setAiRecommended(mapped);
      go("category");
    });
  }
  function openDiary(item: ServerDiary) {
    void run(async () => {
      const latest = await server.diary(item.id);
      setSelectedDiary(latest);
      go("detail");
    });
  }
  function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credentials = { email: email.trim(), password };
    if (page === "signup" && ([...password].length < 15 || [...password].length > 128)) {
      setError("비밀번호는 15~128자로 입력해 주세요.");
      return;
    }
    void run(async () => {
      try {
        if (page === "signup") {
          await server.signup(credentials);
          go("login");
          setMessage("가입했어요! 같은 계정으로 로그인해 주세요.");
          return;
        }
        await server.login(credentials);
        clearAccount();
        go("home");
        await refreshHome();
      } finally { setPassword(""); }
    });
  }
  function saveDiary() {
    if (!draft.trim() || !category) {
      setError("경험 카테고리를 선택해 주세요.");
      return;
    }
    const input = { content: draft.trim(), category };
    const signature = JSON.stringify(input);
    const key = diaryKeys.current.get(signature) ?? crypto.randomUUID();
    diaryKeys.current.set(signature, key);
    void run(async () => {
      const result = await server.createDiary(input, key);
      diaryKeys.current.clear();
      setSelectedDiary(result);
      setLastReward(result.reward);
      setDate(result.diaryDate);
      setDiaries((items) => upsert(items.filter((item) => item.diaryDate === result.diaryDate), result));
      if (result.diaryDate.slice(0, 7) === calendarMonth) {
        setMonthDiaries((items) => upsert(items, result));
      }
      setCursor(null);
      if (result.reward) setRewards((items) => upsert(items, result.reward!));
      setDraft("");
      go("reward");
    });
  }
  function editDiary() {
    if (!selectedDiary || !draft.trim() || !category) {
      setError("일기 내용과 경험 카테고리를 확인해 주세요.");
      return;
    }
    void run(async () => {
      const result = await server.updateDiary(selectedDiary.id, { content: draft.trim(), category });
      setSelectedDiary(result);

      setDiaries((items) => upsert(items, result));
      setMonthDiaries((items) => items.some((item) => item.id === result.id) ? upsert(items, result) : items);
      go("detail");
      setMessage("일기가 수정됐어요.");
    });
  }
  function deleteDiary() {
    if (!selectedDiary) return;
    void run(async () => {
      await server.deleteDiary(selectedDiary.id);
      setDiaries((items) => items.filter((item) => item.id !== selectedDiary.id));
      setMonthDiaries((items) => items.filter((item) => item.id !== selectedDiary.id));
      setSelectedDiary(undefined);

      setLastReward(null);
      go("diaries");
      setMessage("일기가 삭제됐어요. 이미 받은 먹이는 유지돼요.");
    });
  }
  function feed() {
    if (!bear || !food || lock.current || feedingAnimation) return;
    setFeedingAnimation(true);
    const signature = bear.id + ":" + food.id;
    const key = feedingKeys.current.get(signature) ?? crypto.randomUUID();
    feedingKeys.current.set(signature, key);
    const startedAt = Date.now();
    void run(async () => {
      try {
        const result = await server.feed(bear.id, food.id, key);
        feedingKeys.current.delete(signature);
        // Preserve the demo's short "냠냠" animation without delaying the API call.
        const remaining = Math.max(0, 850 - (Date.now() - startedAt));
        if (remaining) await new Promise<void>((resolve) => setTimeout(resolve, remaining));
        setRewards((items) => items.filter((item) => item.id !== result.rewardId));
      setSelectedFood("");
      setFeedConfirmOpen(false);
      setCharacters((items) => {
        const updated = upsert(items, result.character);
        return result.newBear ? upsert(updated, result.newBear) : updated;
      });
      if (result.character.stage === "HUMAN") {
        setEvolved(result.character);
        setNewbornBearId(result.newBear?.id ?? "");
        setNewbornName("");
        go("evolution");
      } else {
        go("growth");
        setMessage("먹이를 먹고 한 단계 더 자랐어요!");
      }
      } finally {
        setFeedingAnimation(false);
      }
    });
  }
  function action(label: ReactNode, next: Page, secondary = false) {
    return <Button disabled={busy} secondary={secondary} onClick={() => navigate(next)}>{label}</Button>;
  }
  function choiceList() {
    return <div className="stamp-list" role="group" aria-label="경험 카테고리">
      {categories.map((item) => <button key={item} disabled={busy}
        className={"stamp-choice " + (item === category ? "selected" : "")}
        aria-pressed={item === category} onClick={() => setCategory(item)}>
        <Stamp category={categoryLabels[item]} size={50} />{categoryLabels[item]}
      </button>)}
    </div>;
  }
  function draftInput() {
    return <section className="info-card">
      <label className="field-label" htmlFor="diary-draft">오늘은 어떤 하루였나요?</label>
      <textarea className="field" id="diary-draft" maxLength={5000} value={draft}
        disabled={busy} placeholder="오늘 있었던 일을 적어 보세요." onChange={(e) => setDraft(e.target.value)} />
      <span className="card-copy">{draft.length} / 5000</span>
    </section>;
  }
  function renderPage(): ReactNode {
    switch (page) {
      case "intro":
        return <WelcomeScreen busy={busy} onStart={() => navigate("login")} onLogin={() => navigate("login")} />;
      case "login":
      case "signup":
        return (
          <AuthForm
            key={page}
            signup={page === "signup"}
            email={email}
            password={password}
            onEmailChange={setEmail}
            onPasswordChange={setPassword}
            onSubmit={submitAuth}
            onSignup={() => {
              setEmail("");
              setPassword("");
              navigate("signup");
            }}
            busy={busy}
          />
        );
      case "home":
        return <>
          <div className="hero-label">
            <div className="home-greeting">
              <span className="eyebrow">오늘도 반가워요{nickname ? ", " + nickname : ""} 🌿</span>
              <strong>{bearName}의 작은 하루</strong>
            </div>
            <button className="balance" aria-label="먹이 가방" disabled={busy}
              onClick={() => navigate("food")}>
              <Stamp category="햇살" size={38} />{rewards.length}
            </button>
          </div>
          <div className="hero-art">
            <GrowthScene growth={bear?.feedingCount ?? 0} height={260} />
            <span className="hero-art-note">오늘의 기록이 {bearName}의 마음이 돼요 ✦</span>
          </div>
          <div className="bear-summary">
            <div className="bear-identity">
              <strong>{bearName}</strong>
              <small>함께 채우는 21개의 하루</small>
              {bear && <button type="button" className="bear-name-edit" disabled={busy}
                onClick={() => {
                  setBearNameDraft(localBearNames[bear.id] || "");
                  go("bear-rename");
                }}>✎ {localBearNames[bear.id] ? "곰 이름 변경" : "곰 이름 짓기"}</button>}
            </div>
            <span className="stage-pill">{bear ? stageLabels[bear.stage] : "기다리는 중"}</span>
          </div>
          {bear && <Growth value={bear.feedingCount} onClick={() => navigate("growth")} />}
          <div className="row">
            <Button disabled={busy || !profile} onClick={beginDiary}>✎ 일기 쓰기</Button>
            {action("먹이 주기", "food", true)}
          </div>
          {!bear && !busy && <p className="muted-note">육성 중인 곰이 없으면 서버 데이터 상태를 확인해 주세요.</p>}
        </>;
      case "diaries":
        return <ServerDiaryCalendar
          month={calendarMonth}
          selectedDate={date}
          monthDiaries={monthDiaries}
          selectedDiaries={diaries}
          loading={calendarLoading}
          busy={busy}
          error={calendarError}
          cursor={cursor}
          onMonthChange={changeCalendarMonth}
          onDateChange={(value) => { if (!busy) void run(() => loadDay(value)); }}
          onOpenDiary={openDiary}
          onMore={() => { if (cursor) void run(() => loadDay(date, cursor)); }}
          onNewDiary={beginDiary}
        />;
      case "write":
        return <>
          <div className="date">{seoulToday()}</div>
          <div className="diary-editor">
            <label className="field-label" htmlFor="diary-draft">오늘은 어떤 하루였나요?</label>
            <textarea className="field" id="diary-draft" maxLength={5000}
              value={draft} disabled={busy}
              placeholder="오늘의 마음을 자유롭게 적어 보세요."
              onChange={(e) => setDraft(e.target.value)} />
            <p className="muted-note">{draft.length} / 5000자 · 첫 일기에만 먹이 1개</p>
          </div>
          <div className="diary-actions">
            <Button disabled={!draft.trim() || busy} onClick={classifyDiary}>✨ AI에게 경험 추천받기</Button>
            <Button secondary disabled={!draft.trim() || busy} onClick={() => {
              setCategory(null);
              setAiRecommended(null);
              go("category");
            }}>직접 선택하기</Button>
          </div>
          <p className="muted-note center-note">AI 추천을 선택하면 이 일기가 Gemini로 전송돼요. 추천 결과는 직접 변경할 수 있어요.</p>
          {action("취소", "diaries", true)}
        </>;
      case "category":
        return <>
          <div className="category-guide">
            <span className="eyebrow">{aiRecommended ? "✦ Gemini AI의 추천" : "오늘의 경험"}</span>
            <strong>{category ? categoryLabels[category] : "어떤 경험이었나요?"}{category ? " · " + ({
              SUNLIGHT: "기쁘고 행복했던 순간", MOONLIGHT: "속상하거나 마음이 무거웠던 순간",
              WISDOM: "새롭게 배우고 깨달았던 순간", COURAGE: "두려움을 넘어 도전했던 순간",
              LOVE: "누군가와 마음을 나눈 순간",
            } as Record<ServerCategory, string>)[category] : ""}</strong>
            <p>{aiRecommended ? "AI 추천은 참고용이에요. 마음에 들지 않으면 다른 도장을 선택해 주세요." : "오늘의 마음에 가장 가까운 도장을 골라 주세요."}</p>
          </div>
          {choiceList()}
          <Button disabled={busy || !draft.trim() || !category} onClick={saveDiary}>일기 저장하기</Button>
          {action("일기 다시 쓰기", "write", true)}
        </>;
      case "reward":
        return lastReward ? <>
          <div className="reward-celebrate">
            <span className="eyebrow">오늘의 기록 완료 ✨</span>
            <h2>작은 선물이 도착했어요!</h2>
            <div className="reward-food">
              <FoodIcon kind={foodLabel(lastReward)} category={categoryLabels[lastReward.category]} size={96} />
            </div>
            <strong>{categoryLabels[lastReward.category]} {foodLabel(lastReward)} ×1</strong>
            <p>오늘의 마음이 곰에게 전해질 거예요.</p>
          </div>
          {action("먹이 주러 가기", "food")}{action("일기장으로", "diaries", true)}
        </> : <>
          <div className="reward-celebrate">
            <span className="eyebrow">오늘의 기록 완료 ✨</span>
            <h2>오늘도 한 페이지를 채웠어요!</h2>
            <GrowthScene growth={bear?.feedingCount ?? 0} height={189} />
            <p>오늘의 먹이는 이미 받았지만, 일기는 얼마든지 쓸 수 있어요.</p>
          </div>
          {action("일기장으로 돌아가기", "diaries")}
        </>;
      case "detail":
        return selectedDiary ? <>
          <div className="date">{selectedDiary.diaryDate}</div>
          <section className="info-card"><div className="diary-body">{selectedDiary.content}</div></section>
          <Card title={"오늘의 경험 · " + categoryLabels[selectedDiary.category]}><Stamp category={categoryLabels[selectedDiary.category]} /></Card>
          {humans.length > 0 && <Button secondary disabled={busy} onClick={() => {
            setMemoryHumanId((current) => humans.some((human) => human.id === current)
              ? current : humans[humans.length - 1].id);

            go("memory");
          }}>✦ AI로 이 일기 회상하기</Button>}
          <Button disabled={busy} onClick={() => { setDraft(selectedDiary.content); setCategory(selectedDiary.category); setAiRecommended(null); go("edit"); }}>일기 수정</Button>
          {action("삭제하기", "delete", true)}{action("일기 보관함", "diaries", true)}
        </> : action("일기 보관함", "diaries");
      case "edit":
        return <>{draftInput()}{choiceList()}<Button disabled={busy || !draft.trim() || !category} onClick={editDiary}>수정 완료</Button>{action("취소", "detail", true)}</>;
      case "delete":
        return <><Card title="이 일기를 삭제할까요?">이미 지급된 먹이는 회수되지 않아요.</Card>
          <Button disabled={busy} onClick={deleteDiary}>삭제하기</Button>{action("취소", "detail", true)}</>;
      case "food": {
        const groups = categories.flatMap((category) =>
          (["GARLIC", "MUGWORT"] as const).map((kind) => ({
            category, kind,
            items: rewards.filter((item) => item.category === category && item.foodType === kind),
          })),
        ).filter((group) => group.items.length > 0);
        return <>
          <div className="food-intro">
            <GrowthScene growth={bear?.feedingCount ?? 0} height={205} />
            <div><strong>오늘도 한 입, 한 뼘 🌱</strong><span>소중한 경험을 전해 주세요.</span></div>
          </div>
          <div className="inventory-title"><strong>내 먹이</strong><span>총 {rewards.length}개</span></div>
          {groups.length > 0 ? <div className="food-inventory">
            {groups.map((group) => {
              const picked = group.items[0];
              return <button key={group.category + group.kind} disabled={busy || !bear}
                className={"food-item " + (food?.id === picked.id ? "selected" : "")}
                onClick={() => { setSelectedFood(picked.id); setFeedConfirmOpen(true); }}>
                <FoodIcon kind={foodLabel(picked)} category={categoryLabels[group.category]} size={48} />
                <strong>{categoryLabels[group.category]} {foodLabel(picked)}</strong>
                <span>×{group.items.length}</span>
              </button>;
            })}
          </div> : <div className="empty-note"><span>🌿</span><strong>아직 먹이가 없어요</strong>
            <small>일기를 적으면 작은 선물이 찾아와요.</small></div>}
          {bear && <Growth value={bear.feedingCount} />}
          {!rewards.length && <Button disabled={busy} onClick={beginDiary}>✎ 일기 쓰기</Button>}
          {feedConfirmOpen && food && bear && <div className="feed-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !busy) setFeedConfirmOpen(false);
            }}>
            <div className="feed-sheet" role="dialog" aria-modal="true" aria-labelledby="server-feed-title">
              <button className="sheet-close" disabled={busy} aria-label="닫기"
                onClick={() => setFeedConfirmOpen(false)}>×</button>
              <div className={"sheet-art " + (feedingAnimation ? "is-feeding" : "")}><FoodIcon kind={foodLabel(food)}
                category={categoryLabels[food.category]} size={82}/></div>
              <h2 id="server-feed-title">{categoryLabels[food.category]} {foodLabel(food)} 먹이기</h2>
              <p>한 입 먹으면 조금 더 성장해요.</p>
              {feedingAnimation && <div className="feed-wait" role="status">냠냠! 맛있게 먹는 중…</div>}
              <Button disabled={busy} onClick={feed}>{feedingAnimation ? "먹고 있어요…" : "먹이 주기"}</Button>
              <Button secondary disabled={busy} onClick={() => setFeedConfirmOpen(false)}>나중에 줄래요</Button>
            </div>
          </div>}
        </>;
      }
      case "growth":
        return bear ? <>
          <GrowthScene growth={bear.feedingCount} height={228} />
          <div className="growth-explainer">
            <strong>한 입씩, 사람에 가까워져요</strong>
            <p>하루의 경험을 담은 먹이를 줄 때마다 곰이 조금씩 성장해요.</p>
          </div>
          <Growth value={bear.feedingCount} />
          <div className="stage-list">{([0, 4, 9, 15, 21]).map((count, idx) =>
            <div key={count} className={"stage " + (bear.feedingCount >= count ? "reached" : "")}>
              <strong>{count}개</strong>{["아기곰", "조금 큰 곰", "어른곰", "반곰반인간", "인간"][idx]}
            </div>)}</div>
          <div className="settings-explain"><strong>지금까지 모은 경험</strong>
            <p>{categories.filter((item) => (bear.personalityCounts[item] ?? 0) > 0)
              .map((item) => categoryLabels[item] + " " + bear.personalityCounts[item] + "번").join(" · ") || "첫 경험을 기다려요."}</p>
          </div>
          {action("우리 곰으로", "home")}
        </> : action("우리 곰으로", "home");
      case "evolution": {
        const ranked = evolved ? [...categories].sort((a, b) =>
          (evolved.personalityCounts[b] ?? 0) - (evolved.personalityCounts[a] ?? 0)) : [];
        const first = ranked[0];
        const second = ranked[1];
        const hasFirst = Boolean(evolved && first && (evolved.personalityCounts[first] ?? 0) > 0);
        const hasSecond = Boolean(evolved && second && (evolved.personalityCounts[second] ?? 0) > 0);
        return <>
          <Art kind="human" height={255} />
          <div className="evolved-message">
            <span className="eyebrow">21개의 경험을 모았어요 ✦</span>
            <h2>{evolved ? (localBearNames[evolved.id] || "우리 곰") : "우리 곰"}의 새로운 모습!</h2>
            <p>함께 기록한 하루들이 소중한 기억으로 남았어요.</p>
            {(hasFirst || hasSecond) && <div className="evolved-traits">
              {hasFirst && <span>주 성향 · {categoryLabels[first]}</span>}
              {hasSecond && <span>부 성향 · {categoryLabels[second]}</span>}
            </div>}
          </div>
          {newbornBearId && <div className="hint-pill">🌱 새로운 아기곰이 태어났어요. 다음 이야기도 시작해 볼까요?</div>}
          {newbornBearId ? action("새 아기곰 이름 짓기", "bear-name") : action("우리 곰 만나기", "home")}
          {action("성장한 친구 만나기 · 도감", "collection", true)}
        </>;
      }
      case "collection": {
        return <>
          <div className="collection-cover">
            <Art kind={humans.length ? "human" : "bear"} height={229} />
            <div className="cover-caption">
              <span className="eyebrow">OUR STORIES</span>
              <strong>{humans.length ? humans.length + "명의 성장 이야기" : "첫 번째 이야기를 기다려요"}</strong>
            </div>
          </div>
          {humans.length ? <>
            <div className="character-grid">
              {humans.map((item, index) => {
                const ranked = [...categories].sort((a, b) =>
                  (item.personalityCounts[b] ?? 0) - (item.personalityCounts[a] ?? 0));
                const primary = ranked[0];
                const secondary = ranked[1];
                const primaryCount = item.personalityCounts[primary] ?? 0;
                const secondaryCount = item.personalityCounts[secondary] ?? 0;
                return <button type="button" key={item.id} className="character-tile" disabled={busy}
                  onClick={() => openHumanMemory(item.id)}>
                  <div className="character-icon"><Stamp category={categoryLabels[primary]} size={48} /></div>
                  <strong>{localBearNames[item.id] || "성장한 친구 " + (index + 1)}</strong>
                  <span>{primaryCount > 0 ? categoryLabels[primary] + "의 마음" : "성장 완료"}{secondaryCount > 0 ? " · " + categoryLabels[secondary] : ""}</span>
                  <small className="character-memory-link">이 친구의 기억 듣기 ›</small>
                </button>;
              })}
            </div>
            <p className="muted-note center-note">친구를 누르면 허용된 일기를 바탕으로 Gemini가 자동으로 기억을 들려줘요.</p>
          </> : <div className="empty-note">
            <span aria-hidden="true">🐻</span>
            <strong>아직 완성된 친구가 없어요</strong>
            <small>일기를 쓰고 곰을 키우면 이곳에 기록돼요.</small>
          </div>}
          {action("우리 가족", "family", true)}
          {action("우리 곰 만나기", "home")}
        </>;
      }
      case "memory":
        return memoryHuman && profile?.userId ? <ServerMemory
          key={profile.userId + ":" + memoryHuman.id}
          humanId={memoryHuman.id}
          humanName={localBearNames[memoryHuman.id] || "우리 친구"}
          userId={profile.userId}
          preferredDiary={selectedDiary}
          onRename={() => {
            setHumanNameDraft(localBearNames[memoryHuman.id] || "");
            go("human-name");
          }}
          onOpenDiary={openDiary}
        /> : action("도감으로 돌아가기", "collection");
      case "qa-evolution":
        return <>
          <div className="settings-explain">
            <strong>진화 화면 미리보기 · 가상 데이터</strong>
            <p>실제 서버의 곰, 먹이, 성장 수치는 변경하지 않아요.</p>
          </div>
          <GrowthScene growth={qaEvolved ? 21 : 20} height={248} />
          <div className="growth-explainer">
            <strong>{qaEvolved ? "21개의 경험 · 인간 진화 성공!" : "20개의 경험 · 진화 직전"}</strong>
            <p>{qaEvolved ? "새로운 아기곰이 태어나는 장면을 체험해요." : "가상 먹이를 하나 주고 진화를 체험해 보세요."}</p>
          </div>
          <Button onClick={() => setQaEvolved(!qaEvolved)}>{qaEvolved ? "처음부터 다시 보기" : "가상 먹이 주고 진화하기"}</Button>
          <p className="muted-note">실제 백엔드의 진화 API까지 검증하려면 성장치가 준비된 서버 테스트 계정이 필요해요.</p>
          {action("실제 서버 화면으로", "home", true)}
        </>;
      case "human-name":
        return memoryHuman ? <>
          <div className="memory-character">
            <Art kind="human" height={194} />
            <span>함께 자란 친구에게 이름을 선물해요.</span>
          </div>
          <div className="name-form">
            <label className="field-label" htmlFor="human-name-field">친구 이름</label>
            <input id="human-name-field" className="field" maxLength={20}
              placeholder="예: 몽실이" value={humanNameDraft}
              onChange={(event) => setHumanNameDraft(event.target.value)} />
            <p className="muted-note">이름은 현재 이 브라우저에만 저장돼요. 서버 이름 변경 API는 아직 없어요.</p>
          </div>
          <Button disabled={!humanNameDraft.trim()} onClick={() => {
            setLocalBearNames((previous) => ({ ...previous, [memoryHuman.id]: humanNameDraft.trim() }));
            go("memory");
          }}>이름 저장하기</Button>
          {action("기억으로 돌아가기", "memory", true)}
        </> : action("도감으로 돌아가기", "collection");
      case "family":
      case "family-pick":
      case "family-egg":
        return <ServerFamily
          view={page === "family-pick" ? "pick" : page === "family-egg" ? "egg" : "home"}
          humans={humans} residents={familyResidentIds} names={localBearNames}
          busy={busy}
          onView={(view) => go(view === "pick" ? "family-pick" : view === "egg" ? "family-egg" : "family")}
          onInvite={inviteToFamily}
          onMemory={openHumanMemory}
        />;
      case "bear-rename":
        return bear ? <>
          <div className="egg-experience">
            <GrowthScene growth={bear.feedingCount} height={220} />
            <h2>우리 곰에게 이름을 선물해요</h2>
            <p>지금 키우고 있는 곰의 이름을 자유롭게 지어 주세요.</p>
          </div>
          <div className="name-form">
            <label className="field-label" htmlFor="active-bear-name">곰 이름</label>
            <input id="active-bear-name" className="field" maxLength={20}
              value={bearNameDraft} placeholder="예: 몽실이"
              onChange={(event) => setBearNameDraft(event.target.value)} />
            <p className="muted-note">이 이름은 현재 계정으로 로그인한 이 브라우저에만 저장돼요. 다른 기기로는 동기화되지 않아요.</p>
          </div>
          <Button disabled={busy || !bearNameDraft.trim()} onClick={() => {
            setLocalBearNames((previous) => ({ ...previous, [bear.id]: bearNameDraft.trim() }));
            go("home");
          }}>이름 저장하기</Button>
          {action("취소", "home", true)}
        </> : action("우리 곰으로 돌아가기", "home");
      case "bear-name":
        return <>
          <div className="egg-experience">
            <GrowthScene growth={0} height={220} />
            <h2>새로운 곰이 태어났어요!</h2>
            <p>우리 곰에게 이름을 선물해 주세요.</p>
          </div>
          <div className="name-form">
            <label className="field-label" htmlFor="server-bear-name">새 곰의 이름</label>
            <input id="server-bear-name" className="field"
              value={newbornName} maxLength={20} placeholder="예: 보리"
              onChange={(event) => setNewbornName(event.target.value)} />
            <p className="muted-note">현재 이름은 이 브라우저에만 저장돼요. 서버의 캐릭터 이름 변경 API는 미연동이에요.</p>
          </div>
          <Button disabled={!newbornName.trim()} onClick={() => {
            setLocalBearNames((previous) => ({ ...previous, [newbornBearId]: newbornName.trim() }));
            setNewbornBearId("");
            go("home");
            void run(refreshHome);
          }}>함께 시작하기</Button>
        </>;
      case "reminders":
        return <>
          <div className="settings-explain">
            <strong>나에게 편한 기록 시간</strong>
            <p>원하는 시간을 설정해 두고 하루를 돌아봐요.</p>
          </div>
          <div className="time-setting">
            <label htmlFor="server-reminder-time">기록하고 싶은 시간</label>
            <div className="time-control">
              <input id="server-reminder-time" type="time" className="field"
                value={reminderTime}
                onChange={(event) => {
                  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(event.target.value)) {
                    setReminderTime(event.target.value);
                    setReminderEnabled(true);
                  }
                }} />
              <button className={"reminder-toggle " + (reminderEnabled ? "enabled" : "")}
                aria-pressed={reminderEnabled} onClick={() => setReminderEnabled(!reminderEnabled)}>
                {reminderEnabled ? "메모 저장" : "시간 메모 꺼짐"}
              </button>
            </div>
            <p className="muted-note">{reminderEnabled
              ? "매일 " + reminderTime + "에 기록할 계획으로 저장했어요. 실제 알림은 발송되지 않아요."
              : "시간을 선택하면 계획을 저장할 수 있어요. 실제 알림은 발송되지 않아요."}</p>
          </div>
          <p className="muted-note">현재는 이 브라우저에 시간만 저장돼요. 실제 기기 알림 발송은 아직 연결되지 않았어요.</p>
          {action("설정 마치기", "settings")}
        </>;
      case "memory-settings":
        return <>
          <div className="settings-explain">
            <strong>내 기록으로 남기는 기억</strong>
            <p>도감에서 인간 친구를 누르면 자동으로 기억을 들려줘요.</p>
          </div>
          <div className="hint-pill">각 친구의 기억 화면에서 '기억에 사용할 일기 관리'를 누르면 원하지 않는 기록을 제외하거나 다시 포함할 수 있어요. 해당 설정은 현재 브라우저에만 저장돼요.</div>
          {humans.length ? <Button onClick={() => openHumanMemory(humans[humans.length - 1].id)}>친구의 기억 설정하기</Button> : <div className="empty-note"><span>🐻</span><strong>먼저 곰을 키워 주세요.</strong></div>}
          {action("설정으로 돌아가기", "settings", true)}
        </>;
      case "profile":
        return <>
          <div className="settings-explain">
            <strong>내 프로필</strong>
            <p>하루곰에서 사용할 별명을 정해 주세요.</p>
          </div>
          <div className="name-form">
            <label className="field-label" htmlFor="server-nickname">나의 별명</label>
            <input id="server-nickname" className="field" maxLength={20}
              value={nicknameDraft} placeholder="예: 꿈꾸는 곰"
              onChange={(event) => setNicknameDraft(event.target.value)} />
            <p className="muted-note">별명은 이 브라우저에서만 사용해요. 서버 계정 이메일은 변경되지 않아요.</p>
          </div>
          <Button disabled={busy} onClick={() => {
            const name = nicknameDraft.trim();
            if (profile?.userId) {
              localStorage.setItem("harugom-server-nickname:" + profile.userId, name);
              setNickname(name);
              go("settings");
            }
          }}>별명 저장하기</Button>
          {action("취소", "settings", true)}
        </>;
      case "data-privacy":
        return <>
          <div className="settings-explain">
            <strong>내 일기와 정보는 어디에 저장될까요?</strong>
            <p>실제 서버 연동 모드에서 사용하는 데이터의 위치를 확인해 주세요.</p>
          </div>
          <Card title="서버에 저장되는 내용">계정 정보, 일기 원문과 경험 분류, 먹이 및 곰 성장 기록</Card>
          <Card title="AI에 전송되는 내용">AI 경험 추천 버튼을 누르면 작성한 일기, 인간 캐릭터의 기억 화면을 열면 회상에 허용된 일기 한 편</Card>
          <Card title="현재 브라우저에만 저장되는 내용">프로필 별명, 곰과 인간의 이름, 가족 배치, 기억 제외 설정, 기록 시간 메모</Card>
          <p className="muted-note">기억 제외는 이후 회상 요청에만 반영돼요. 이미 AI에 전송된 내용이나 서버의 일기 원본을 삭제하지는 않아요. 이 브라우저의 저장 내용을 지우면 별명과 제외 설정 등이 사라질 수 있어요.</p>
          {action("설정으로 돌아가기", "settings")}
        </>;
      case "settings":
        return <>
          <div className="setting-links">
            <button onClick={() => {
              setNicknameDraft(nickname);
              go("profile");
            }}><span>☺</span><strong>내 프로필</strong><small>별명 변경</small><b>›</b></button>
            <button onClick={() => go("data-privacy")}><span>▤</span><strong>일기와 개인정보</strong><small>데이터 보관 및 AI 이용</small><b>›</b></button>
            <button onClick={() => go("reminders")}><span>◷</span><strong>기록 시간 설정</strong><small>실제 알림은 아직 미지원</small><b>›</b></button>
            <button onClick={() => go("memory-settings")}><span>✦</span><strong>기억 사용 설정</strong><small>회상 데이터 관리</small><b>›</b></button>
          </div>
          <Card title="내 계정">{profile?.email ?? "회원 정보를 불러오지 못했어요."}</Card>
          <Button disabled={busy} onClick={() => void run(async () => {
            const revoked = await server.logout();
            clearAccount();
            go("login");
            if (!revoked) setMessage("이 브라우저에서는 로그아웃했어요. 서버에 연결할 수 없어 서버 세션 종료는 확인하지 못했어요.");
          })}>로그아웃</Button>{action("홈으로", "home", true)}
        </>;
    }
  }

  const loggedIn = hasSession();
  const navActive: "home" | "diaries" | "collection" | "family" | null =
    ["home", "growth", "food", "evolution", "bear-name", "bear-rename"].includes(page)
      ? "home"
      : ["diaries", "write", "category", "reward", "detail", "edit", "delete"].includes(page)
        ? "diaries"
        : ["collection", "memory", "human-name", "memory-settings"].includes(page)
          ? "collection"
          : ["family", "family-pick", "family-egg"].includes(page) ? "family" : null;
  const authPage = page === "intro" || page === "login" || page === "signup";
  return <div className="workspace">
    <main className={`phone${authPage ? " auth-phone" : ""}${page === "intro" ? " welcome-phone" : ""}`} aria-label="하루곰">
      <div className="status"><span>{new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false })}</span><span>●●● 100%</span></div>
      {!authPage && <header className="sign">🌱 사람 만드는 중 {loggedIn && <button disabled={busy} className="settings" aria-label="설정" onClick={() => navigate("settings")}>♧</button>}</header>}
      <section className={authPage ? "content auth-content" : "content"}>
        {!authPage && page !== "home" && <Heading title={pageTitles[page]} />}
        {authPage && renderPage()}
        {busy && <div className="notice" role="status">불러오는 중…</div>}
        {error && <div className="notice" role="alert">{error}</div>}
        {message && <div className="notice" role="status">{message}</div>}
        {!authPage && renderPage()}
      </section>
      {loggedIn && !authPage && <nav className="navigation" aria-label="하단 메뉴">
        {([["⌂", "우리 곰", "home"], ["▤", "일기장", "diaries"], ["▣", "도감", "collection"], ["♧", "가족", "family"]] as const).map(([icon, label, target]) =>
          <button key={target} disabled={busy} className={navActive === target ? "active" : ""} onClick={() => navigate(target)}><span>{icon}</span>{label}</button>)}
      </nav>}
    </main>
    {showQaTools && <aside className="preview">
      <h2>하루곰 · 서버 QA 도구</h2>
      <p>실제 계정과 DB는 변경하지 않는 진화 장면 미리보기예요.</p>
      <Button secondary onClick={() => { setQaEvolved(false); go("qa-evolution"); }}>
        가상 진화 직전 체험
      </Button>
      <small>이 영역은 가상 시연입니다. 실제 성장 기록은 연결된 백엔드 계정에서 확인해 주세요.</small>
    </aside>}
  </div>;
}
