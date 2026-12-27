import { Art, Button, Stamp } from "./UI";
import type { Bear, ServerCategory } from "../services/server";
import { categoryLabels } from "../services/server";

type Props = {
  view: "home" | "pick" | "egg";
  humans: Bear[];
  residents: string[];
  names: Record<string, string>;
  busy: boolean;
  onView: (view: "home" | "pick" | "egg") => void;
  onInvite: (id: string) => void;
  onMemory: (id: string) => void;
};

const order: ServerCategory[] = ["SUNLIGHT", "MOONLIGHT", "WISDOM", "COURAGE", "LOVE"];
function primary(item: Bear): ServerCategory {
  return [...order].sort((a, b) =>
    (item.personalityCounts[b] ?? 0) - (item.personalityCounts[a] ?? 0))[0];
}

// The backend provides real human character IDs. Family placement remains
// explicitly local-only until a server family API becomes available.
export function ServerFamily({ view, humans, residents, names, busy, onView, onInvite, onMemory }: Props) {
  const placed = humans.filter((item) => residents.includes(item.id));
  const unplaced = humans.filter((item) => !residents.includes(item.id));

  if (view === "egg") return (
    <div className="egg-experience">
      <Art kind="egg" height={228} />
      <h2>{placed.length >= 2 ? "특별한 인연이 모였어요!" : "특별한 알을 기다리는 중"}</h2>
      <p>인간이 된 친구 두 명을 가족의 집에 모으면 특별한 알의 이야기가 열려요.</p>
      <p className="muted-note center-note">현재 특별 알 지급 및 부화 기능은 아직 구현되지 않았어요.</p>
      <Button onClick={() => onView("home")}>우리 집으로 돌아가기</Button>
    </div>
  );

  if (view === "pick") return (
    <>
      <div className="section-intro">집으로 초대할 친구를 골라 주세요.</div>
      {unplaced.length ? <div className="character-list">
        {unplaced.map((item, i) => (
          <button key={item.id} className="character-row" type="button" disabled={busy}
            onClick={() => onInvite(item.id)}>
            <Stamp category={categoryLabels[primary(item)]} size={49}/>
            <span><strong>{names[item.id] || "성장한 친구 " + (i + 1)}</strong>
              <small>{categoryLabels[primary(item)]}의 마음</small></span>
            <b aria-hidden="true">＋</b>
          </button>
        ))}
      </div> : <div className="empty-note">
        <span>🏡</span><strong>초대할 친구가 없어요</strong>
        <small>곰을 키워 새로운 친구를 만나 보세요.</small>
      </div>}
      <p className="muted-note">가족 배치는 이 브라우저에만 저장돼요. 서버에 저장되는 기능은 아직 없어요.</p>
      <Button secondary onClick={() => onView("home")}>집으로 돌아가기</Button>
    </>
  );

  return (
    <>
      <div className="family-home">
        <span className="family-roof" aria-hidden="true">⌂</span>
        <strong>기억이 모이는 작은 집</strong>
        <p>{placed.length ? "함께 자란 친구들이 살고 있어요." : "아직 집이 조용해요. 첫 친구를 맞이해 볼까요?"}</p>
        <div className="family-portraits">
          {placed.length ? placed.map((item, i) => (
            <button type="button" className="family-resident" key={item.id} disabled={busy}
              onClick={() => onMemory(item.id)}>
              <div className="resident-avatar"><Stamp category={categoryLabels[primary(item)]} size={44}/></div>
              <strong>{names[item.id] || "성장한 친구 " + (i + 1)}</strong>
              <small>기억 듣기 ›</small>
            </button>
          )) : <span className="family-vacant">🌿 곰이 인간이 되면 이곳으로 초대할 수 있어요</span>}
        </div>
      </div>
      {unplaced.length ? <Button disabled={busy} onClick={() => onView("pick")}>+ 친구 가족으로 맞이하기</Button>
        : <p className="muted-note center-note">새로운 친구가 생기면 이곳으로 초대해 보세요.</p>}
      <div className="family-progress">
        <div className="family-progress-top"><strong>특별한 알</strong><span>{Math.min(placed.length, 2)} / 2명</span></div>
        <progress value={Math.min(placed.length, 2)} max={2}/>
        <p>인간이 된 친구 두 명이 모이면 특별한 알의 이야기가 열려요.</p>
        <button className="inline-arrow" type="button" onClick={() => onView("egg")}>특별한 알 알아보기 ›</button>
      </div>
      <p className="muted-note">가족 배치 정보는 이 브라우저에만 저장돼요. 특별 알 지급·부화는 현재 시연용 화면이에요.</p>
    </>
  );
}
