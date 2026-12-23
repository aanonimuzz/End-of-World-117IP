import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import {
  Activity, ArrowDownRight, ArrowUpRight, BookOpen, Check, ChevronDown,
  ChevronRight, CircleAlert, Clipboard, ExternalLink, Globe2, LockKeyhole,
  LogOut, MonitorPlay, Plus, Radio, RefreshCw, ShieldCheck, Signal,
  Skull, Users,
} from 'lucide-react';
import {
  getGetPublicRoomQueryKey, getGetReferenceCatalogQueryKey, getGetRoomWorkspaceQueryKey, useControlRoom, useCreateRoom, useCreateRoomCheckpoint, useGetPublicRoom, useGetReferenceCatalog, useGetRoomWorkspace,
  useIssueJoinCredentials, useJoinRoom, useResolveRoomRound, useRestoreRoomCheckpoint, useSimulateSandbox,
  useSubmitTeamDecision,
} from '@workspace/api-client-react';
import {
  Difficulty, RoomControlInputAction, SubmissionInputPhase,
} from '@workspace/api-client-react';
import type { Credential, PublicRoom, ReferenceCatalog, SandboxSimulation, Workspace } from '@workspace/api-client-react';
import { Link, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import './index.css';

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const queryClient = new QueryClient();
function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}
if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');

const appearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#e9aa4b', colorForeground: '#e8e5dc', colorMutedForeground: '#a6a7a5',
    colorDanger: '#d45c4d', colorBackground: '#191e25', colorInput: '#222a33',
    colorInputForeground: '#e8e5dc', colorNeutral: '#e8e5dc',
    fontFamily: 'Manrope, sans-serif', borderRadius: '0.5rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#191e25] rounded-xl w-[420px] max-w-full overflow-hidden border border-[#39414a]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#eee9dc] font-semibold', headerSubtitle: 'text-[#afb1ae]',
    socialButtonsBlockButtonText: 'text-[#e8e5dc]', formFieldLabel: 'text-[#c8c6bc]',
    footerActionLink: 'text-[#efb65a]', footerActionText: 'text-[#a6a7a5]',
    dividerText: 'text-[#a6a7a5]', identityPreviewEditButton: 'text-[#efb65a]',
    formFieldSuccessText: 'text-[#72c49a]', alertText: 'text-[#f0b9ac]',
    logoBox: 'mb-2', logoImage: 'max-h-10', socialButtonsBlockButton: 'border border-[#414a52] bg-[#222a33]',
    formButtonPrimary: 'bg-[#e9aa4b] text-[#161b21] hover:bg-[#f1bd69]',
    formFieldInput: 'bg-[#222a33] border-[#414a52] text-[#eee9dc]',
    footerAction: 'text-[#a6a7a5]', dividerLine: 'bg-[#414a52]',
    alert: 'bg-[#382a28] border-[#8a4e42]', otpCodeFieldInput: 'bg-[#222a33] text-[#eee9dc]',
    formFieldRow: 'text-[#c8c6bc]', main: 'text-[#e8e5dc]',
  },
};

type Lang = 'en' | 'zh';
const copy = {
  en: {
    room: 'Room', teams: 'Teams', branches: 'Systems map', feed: 'Situation log',
    create: 'Create command room', enter: 'Enter a room', title: 'Room title',
    difficulty: 'Difficulty', createRoom: 'Open room', join: 'Join with credential',
    roomCode: 'Room code', credential: 'One-time credential', library: 'Field library',
    projector: 'Projector view', signIn: 'Sign in', signUp: 'Create account',
    provisional: 'PRIVATE BETA · PROVISIONAL RULES',
    disclaimer: 'Rules, balancing, and round outcomes are provisional. This experience is for classroom testing, not deployment.',
    active: 'Active', lobby: 'Lobby', paused: 'Paused', ended: 'Ended', round: 'Round',
    submissions: 'Team submissions', submitted: 'Submitted', waiting: 'Planning',
    control: 'Room controls', start: 'Start round', pause: 'Pause', reopen: 'Reopen',
    end: 'End room', resolve: 'Resolve round', credentials: 'Join credentials',
    issue: 'Issue credentials', seats: 'Seats to issue', private: 'Private team workspace',
    draft: 'Shared team draft', saveDecision: 'Submit decision', assistance: 'Ask for assistance',
    noData: 'No entries have been reported yet.', refreshing: 'Refreshing shared room state',
    retry: 'Try again', loading: 'Loading command data…', notFound: 'Room not found or access is unavailable.',
    language: '繁中', home: 'Home', demo: 'Solo sandbox', demoSub: 'Deterministic bots · play-test only',
    sandboxTitle: 'Test the command interface', sandboxNote: 'Six deterministic bots run through the server engine without saving a room.',
    mapNote: 'Only shared state is shown here. Other teams’ private planning is never exposed.',
    public: 'PUBLIC DISPLAY · PRIVACY FILTERED', allTeams: 'All teams', members: 'members',
    capacity: 'capacity', status: 'Room status', noRoom: 'No room selected', createError: 'Room could not be created.',
    joinError: 'Could not join. Check the code and credential.', requestError: 'Request failed. Try again.',
    languageLabel: 'Language', copied: 'Copied', copy: 'Copy',
    phase: 'Submission phase', assistanceRequest: 'Assistance request', finalDecision: 'Final decision',
    assistanceFor: 'Request assistance for', noAssistance: 'No assistance',
    branchTargets: 'Branch capacity targets', current: 'Current', sendAid: 'Send assistance',
    noTransfer: 'No transfer', gcAmount: 'GC amount', saveSharedDraft: 'Save shared draft',
    finalizeSubmission: 'Finalize submission', authorizedSubmitter: 'You are the authorized submitter for this round.',
    teammateSubmitter: 'A teammate is the authorized submitter. Everyone can edit the shared team draft.',
    saveCheckpoint: 'Save checkpoint', saving: 'Saving…', exportCsv: 'Export room CSV',
    checkpoint: 'Checkpoint', restore: 'Restore', restoreConfirm: 'Restore this checkpoint? Current room and team submissions will be replaced with the saved snapshot.',
    credentialWarning: 'Issuing a new batch invalidates every unclaimed credential from earlier batches. Used seats remain assigned.',
    teacherIncomplete: 'Tier II mappings, mastery perks, chance cards (0/102), loans, reconstruction, liquidation, history charts, recovery attribution, clock penalties, and final composite GDS are incomplete. No Taiwan cases or evidence claims are verified; aid/perk/crisis graph overlays are not implemented.',
    clickEdge: 'Click an edge for its active state. Private source values stay hidden.',
    edgeActive: 'ACTIVE', edgeInactive: 'INACTIVE', edgePrivate: 'PRIVATE',
    edgePositiveRule: 'Positive synergy activates at source capacity ≥ 9.',
    edgeNegativeRule: 'Negative dependency adds decay when source capacity < 3.',
    edgeCurrent: 'Current', edgeProjection: 'Draft projection', edgeAtSource: 'at source',
    edgePrivateDetail: 'Current source details are private to its assigned team.',
    sandboxSeed: 'Deterministic seed', sandboxRound: 'Resolve through round',
    runBots: 'Run deterministic bots', noPersistence: 'NO PERSISTENCE',
    botRules: 'Six rule-based bots invest one affordable capacity step each round. The same seed and settings always return the same result. This sandbox does not save a room.',
    botPlans: 'Bot plans this round', rawGds: 'Raw GDS points',
  },
  zh: {
    room: '房間', teams: '隊伍', branches: '系統地圖', feed: '情勢紀錄',
    create: '建立指揮室', enter: '進入房間', title: '房間標題',
    difficulty: '難度', createRoom: '開啟房間', join: '使用憑證加入',
    roomCode: '房間代碼', credential: '一次性憑證', library: '現場資料庫',
    projector: '投影畫面', signIn: '登入', signUp: '建立帳戶',
    provisional: '私人測試版 · 暫定規則',
    disclaimer: '規則、平衡與回合結果皆為暫定。本體驗供課堂測試，尚未準備好部署。',
    active: '進行中', lobby: '大廳', paused: '已暫停', ended: '已結束', round: '回合',
    submissions: '隊伍提交狀態', submitted: '已提交', waiting: '規劃中',
    control: '房間控制', start: '開始回合', pause: '暫停', reopen: '重新開放',
    end: '結束房間', resolve: '結算回合', credentials: '加入憑證',
    issue: '簽發憑證', seats: '簽發席位數', private: '私人隊伍工作區',
    draft: '隊伍共享草稿', saveDecision: '提交決策', assistance: '請求協助',
    noData: '目前沒有回報項目。', refreshing: '正在同步共享房間狀態',
    retry: '重試', loading: '正在載入指揮資料…', notFound: '找不到房間或無法存取。',
    language: 'EN', home: '首頁', demo: '單人沙盒', demoSub: '確定性機器人 · 僅供測試',
    sandboxTitle: '測試指揮介面', sandboxNote: '六個確定性機器人會執行伺服器引擎，但不會儲存房間。',
    mapNote: '此處僅顯示共享狀態，絕不公開其他隊伍的私人規劃。',
    public: '公開投影 · 隱私過濾', allTeams: '所有隊伍', members: '成員',
    capacity: '容量', status: '房間狀態', noRoom: '未選擇房間', createError: '無法建立房間。',
    joinError: '無法加入，請檢查代碼與憑證。', requestError: '請求失敗，請重試。',
    languageLabel: '語言', copied: '已複製', copy: '複製',
    phase: '提交階段', assistanceRequest: '請求協助', finalDecision: '最終決策',
    assistanceFor: '選擇需要協助的分支', noAssistance: '不需要協助',
    branchTargets: '分支容量目標', current: '目前', sendAid: '提供援助',
    noTransfer: '不轉移', gcAmount: 'GC 數量', saveSharedDraft: '儲存共享草稿',
    finalizeSubmission: '正式提交', authorizedSubmitter: '你是本回合的授權提交者。',
    teammateSubmitter: '本回合由隊友正式提交；所有成員都能編輯共享草稿。',
    saveCheckpoint: '儲存檢查點', saving: '儲存中…', exportCsv: '匯出房間 CSV',
    checkpoint: '檢查點', restore: '還原', restoreConfirm: '要還原此檢查點嗎？目前房間和隊伍提交將由已儲存的快照取代。',
    credentialWarning: '重新簽發會使先前尚未使用的憑證失效；已加入的席位不受影響。',
    teacherIncomplete: 'Tier II 對應、精通加成、機會卡（0/102）、貸款、重建、清算、歷史圖表、復原歸因、時鐘懲罰與最終 GDS 綜合公式尚未完成。沒有經查證的台灣案例或證據；援助／加成／危機溢出圖層也尚未實作。',
    clickEdge: '點擊連線查看啟用狀態。私人來源數值會隱藏。',
    edgeActive: '啟用', edgeInactive: '未啟用', edgePrivate: '私人',
    edgePositiveRule: '來源容量達 9 以上時，正向協同作用會啟用。',
    edgeNegativeRule: '來源容量低於 3 時，負向依賴會增加衰退。',
    edgeCurrent: '目前', edgeProjection: '草稿推算', edgeAtSource: '來源容量',
    edgePrivateDetail: '來源分支的目前狀態僅供其所屬隊伍查看。',
    sandboxSeed: '確定性種子', sandboxRound: '模擬至回合',
    runBots: '執行確定性機器人', noPersistence: '不會儲存',
    botRules: '六個規則型機器人每回合投資一個可負擔的容量步階。相同種子與設定會得到相同結果。沙盒不會儲存房間。',
    botPlans: '本回合機器人計畫', rawGds: '原始 GDS 點數',
  },
} as const;
type Texts = { [Key in keyof typeof copy.en]: string };
function useLang() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('eotw-lang') === 'zh' ? 'zh' : 'en'));
  const toggle = () => setLang((prev) => {
    const next = prev === 'en' ? 'zh' : 'en';
    localStorage.setItem('eotw-lang', next);
    return next;
  });
  return { lang, t: copy[lang], toggle };
}
function LangButton({ lang, onClick }: { lang: Lang; onClick: () => void }) {
  return <button className="lang-toggle" onClick={onClick} data-testid="button-language-toggle" aria-label="Switch language"><Globe2 size={15} /> {copy[lang].language}</button>;
}
function Brand({ compact = false }: { compact?: boolean }) {
  return <Link href="/" className={`brand ${compact ? 'brand-compact' : ''}`} data-testid="link-home"><span className="brand-mark"><Skull size={18} strokeWidth={1.8} /></span><span><b>END OF THE WORLD</b><small>2030 / CLASSROOM SIMULATION · v0.11.2 BETA</small></span></Link>;
}
function Header({ lang, toggle, children }: { lang: Lang; toggle: () => void; children?: ReactNode }) {
  return <header className="topbar"><Brand />{children}<div className="topbar-actions"><LangButton lang={lang} onClick={toggle} /></div></header>;
}
function Shell({ children, lang, toggle, title, eyebrow }: { children: ReactNode; lang: Lang; toggle: () => void; title: string; eyebrow?: string }) {
  return <div className="app-shell"><Header lang={lang} toggle={toggle} /><main className="page-wrap"><div className="page-heading"><div><div className="eyebrow">{eyebrow || 'CRISIS RESPONSE NETWORK'}</div><h1>{title}</h1></div><nav className="quick-nav"><Link href="/library" data-testid="link-library"><BookOpen size={15} />{copy[lang].library}</Link><Link href="/sandbox" data-testid="link-sandbox"><Activity size={15} />{copy[lang].demo}</Link></nav></div>{children}</main></div>;
}
function Alert({ children, retry }: { children: React.ReactNode; retry?: () => void }) {
  return <div className="alert-box" role="alert"><CircleAlert size={17} /><span>{children}</span>{retry && <button className="text-button" onClick={retry}>Retry</button>}</div>;
}
function HomePage() {
  const { lang, t, toggle } = useLang();
  const [title, setTitle] = useState('');
  const [difficulty, setDifficulty] = useState<keyof typeof Difficulty>('Beginner');
  const [code, setCode] = useState('');
  const [credential, setCredential] = useState('');
  const [error, setError] = useState('');
  const [, navigate] = useLocation();
  const create = useCreateRoom();
  const join = useJoinRoom();
  const submitCreate = (event: FormEvent) => {
    event.preventDefault(); setError('');
    create.mutate({ data: { title: title.trim(), difficulty: Difficulty[difficulty] } }, {
      onSuccess: (room) => navigate(`/room/${room.id}`),
      onError: () => setError(t.createError),
    });
  };
  const submitJoin = (event: FormEvent) => {
    event.preventDefault(); setError('');
    join.mutate({ data: { roomCode: code.trim(), credential: credential.trim() } }, {
      onSuccess: (workspace) => navigate(`/room/${workspace.room.id}`),
      onError: () => setError(t.joinError),
    });
  };
  return <div className="home-layout">
    <div className="home-backdrop" aria-hidden="true"><div className="radar-ring ring-one" /><div className="radar-ring ring-two" /><div className="radar-center"><Signal size={28} /></div><div className="radar-readout">GLOBAL SYSTEM STATUS <span>UNSTABLE</span><i /></div><div className="coordinates">37°33' N / 126°58' E<br />LOCAL TIME 08:30</div></div>
    <Header lang={lang} toggle={toggle}><span className="beta-chip"><i /> PRIVATE BETA</span></Header>
    <main className="home-content">
      <div className="hero-copy"><div className="eyebrow"><span className="live-dot" /> CLASSROOM CRISIS SIMULATION / 2030</div><h1>THE WORLD<br />IS <em>NOT</em> WAITING.</h1><p className="hero-deck">A shared crisis. Six teams. Decisions that move the same world — while every team’s planning stays their own.</p><div className="hero-actions"><a href="#launch" className="primary-button">Enter command center <ChevronRight size={17} /></a><Link href="/library" className="secondary-link" data-testid="link-field-library"><BookOpen size={16} /> Read the field library</Link></div>
        <div className="beta-disclaimer"><ShieldCheck size={16} /><div><b>{t.provisional}</b><span>{t.disclaimer}</span></div></div>
      </div>
      <div className="status-rail"><div><span>SIMULATION DATE</span><b>2030.04.17</b></div><div><span>NETWORK</span><b className="status-green">CONNECTED / BETA</b></div><div><span>DECISION MODEL</span><b>UNDER REVIEW</b></div></div>
      <section className="launch-panel" id="launch">
        <div className="panel-head"><div><div className="eyebrow">ACCESS TERMINAL / 01</div><h2>Choose your entry point</h2></div><span className="mono-stamp">CLASSROOM ACCESS</span></div>
        {error && <Alert>{error}</Alert>}
        <Show when="signed-in">
          <div className="entry-grid">
            <form onSubmit={submitCreate} className="entry-form">
              <div className="entry-title"><span className="entry-icon"><Plus size={18} /></span><div><h3>{t.create}</h3><p>Set the scenario. Your room code follows.</p></div></div>
              <label>{t.title}<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} placeholder="e.g. The Pacific blackout" data-testid="input-room-title" /></label>
              <label>{t.difficulty}<select value={difficulty} onChange={(e) => setDifficulty(e.target.value as keyof typeof Difficulty)} data-testid="select-difficulty">{Object.keys(Difficulty).map((level) => <option key={level} value={level}>{level}</option>)}</select></label>
              <button className="primary-button full-button" disabled={create.isPending} data-testid="button-create-room">{create.isPending ? 'Opening room…' : t.createRoom}<ChevronRight size={16} /></button>
            </form>
            <form onSubmit={submitJoin} className="entry-form join-form">
              <div className="entry-title"><span className="entry-icon muted-icon"><LockKeyhole size={17} /></span><div><h3>{t.enter}</h3><p>Use the code and individual credential from your teacher.</p></div></div>
              <label>{t.roomCode}<input value={code} onChange={(e) => setCode(e.target.value)} required maxLength={12} placeholder="Room code" data-testid="input-join-code" /></label>
              <label>{t.credential}<input value={credential} onChange={(e) => setCredential(e.target.value)} required minLength={20} maxLength={128} placeholder="Private credential" data-testid="input-join-credential" /></label>
              <button className="outline-button full-button" disabled={join.isPending} data-testid="button-join-room">{join.isPending ? 'Connecting…' : t.join}<ArrowUpRight size={16} /></button>
            </form>
          </div>
        </Show>
        <Show when="signed-out"><div className="sign-in-callout"><div><h3>Teacher access required</h3><p>Sign in to create and manage a room. Students join with their individual credentials.</p></div><div className="callout-actions"><Link href="/sign-in" className="outline-button" data-testid="link-sign-in">{t.signIn}</Link><Link href="/sign-up" className="primary-button" data-testid="link-sign-up">{t.signUp}<ChevronRight size={15} /></Link></div></div></Show>
      </section>
      <div className="home-bottom"><Link href="/projector/ROOM-CODE" data-testid="link-projector"><MonitorPlay size={15} /> Open a projector display <ExternalLink size={13} /></Link><span>Shared consequences. Private deliberation.</span></div>
    </main>
  </div>;
}
function AuthPage({ mode }: { mode: 'in' | 'up' }) {
  return <div className="auth-page"><div className="auth-art"><Brand /><div className="auth-copy"><span className="eyebrow">ACCESS / CLASSIFIED</span><h1>WHEN THE<br />SYSTEMS FAIL,<br /><em>TEAMS DECIDE.</em></h1><p>Your classroom command center for shared decisions and visible consequences.</p><div className="auth-note"><ShieldCheck size={16} /> Private team planning. Shared world state.</div></div><div className="auth-foot">END OF THE WORLD / 2030<br />PRIVATE BETA — RULES SUBJECT TO CHANGE</div></div><div className="auth-form-wrap"><div className="auth-mobile-brand"><Brand /></div>{mode === 'in' ? <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /> : <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />}</div></div>;
}
function ClerkInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  useEffect(() => {
    let last: string | null | undefined;
    const unsub = addListener(({ user }) => {
      const id = user?.id ?? null;
      if (last !== undefined && last !== id) queryClient.clear();
      last = id;
    });
    return unsub;
  }, [addListener, queryClient]);
  return null;
}
function StatusTag({ status }: { status: string }) {
  return <span className={`status-tag status-${status}`}>{status.toUpperCase()}</span>;
}
function TeamGrid({ teams, t }: { teams: Workspace['teams']; t: Texts }) {
  if (!teams.length) return <div className="empty-state"><Users size={20} /><b>No teams in this room yet</b><span>Issue individual credentials to invite participants.</span></div>;
  return <div className="team-list">{teams.map((team, index) => <article className="team-row" key={team.id} data-testid={`team-row-${team.id}`}><div className="team-number">{String(index + 1).padStart(2, '0')}</div><div className="team-ident"><b>{team.name}</b><span>{team.members} {t.members}</span></div><div className="team-gc"><small>GC</small><b>{team.gc ?? '—'}</b></div><span className={`submission-chip ${team.submitted ? 'is-submitted' : ''}`}>{team.submitted ? <><Check size={13} />{t.submitted}</> : t.waiting}</span></article>)}</div>;
}
function SystemsMap({ data, t }: { data: Pick<Workspace, 'teams' | 'branches' | 'edges'> & { privateDraft?: Workspace['privateDraft'] }; t: Texts }) {
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  if (!data.branches.length) return <div className="empty-state"><Activity size={20} /><b>{t.noData}</b></div>;
  const privateDraft = data.privateDraft as Record<string, { payload?: Record<string, unknown> }> | null | undefined;
  const plannedInvestments = Array.isArray(privateDraft?.decision?.payload?.investments)
    ? privateDraft.decision.payload.investments as Array<{ branchId: string; capacity: number }>
    : [];
  return <div className="system-list">
    <div className="edge-summary"><span>{data.edges.length} DIRECTED LINKS</span><small>{t.mapNote} {t.clickEdge}</small></div>
    {data.teams.map((team) => {
      const branches = data.branches.filter((branch) => branch.teamId === team.id);
      return <div className="system-team" key={team.id}><div className="system-team-title"><span className="team-dot" />{team.name}<span>{branches.length} SYSTEMS</span></div>
        {branches.map((branch) => <div className={`branch-row ${branch.collapsed ? 'is-collapsed' : ''}`} key={branch.id}><div className="branch-line" /><div className="branch-main"><b>{branch.name}</b><span>{t.capacity} <strong>{branch.capacity}</strong></span></div><ChevronDown size={14} /></div>)}
      </div>;
    })}
    <div className="edge-list">{data.edges.map((edge, i) => {
      const source = data.branches.find((branch) => branch.id === edge.source);
      const planned = plannedInvestments.find((item) => item.branchId === edge.source);
      const active = source ? (edge.kind === 'positive' ? source.capacity >= 9 : source.capacity < 3) : null;
      const key = `${edge.source}-${edge.target}-${edge.kind}-${i}`;
      return <button type="button" className={`edge-item ${source ? (active ? 'edge-active' : 'edge-inactive') : 'edge-private'} ${selectedEdge === key ? 'selected' : ''}`} key={key} onClick={() => setSelectedEdge(selectedEdge === key ? null : key)} aria-pressed={selectedEdge === key} data-testid={`button-edge-${edge.source}-${edge.target}-${i}`}><span className="edge-label">{edge.source}</span>{edge.kind === 'positive' ? <ArrowUpRight size={14} className="positive" /> : <ArrowDownRight size={14} className="negative" />}<span className="edge-label">{edge.target}</span><small>{source ? (active ? t.edgeActive : t.edgeInactive) : t.edgePrivate}</small></button>;
    })}</div>
    {selectedEdge && (() => {
      const index = Number(selectedEdge.split('-').at(-1));
      const edge = data.edges[index];
      if (!edge) return null;
      const source = data.branches.find((branch) => branch.id === edge.source);
      const target = data.branches.find((branch) => branch.id === edge.target);
      const planned = plannedInvestments.find((item) => item.branchId === edge.source);
      const projectedCapacity = planned?.capacity ?? source?.capacity ?? null;
      const projected = source && planned && planned.capacity !== source.capacity
        ? (edge.kind === 'positive' ? planned.capacity >= 9 : planned.capacity < 3)
        : null;
      return <div className="edge-detail" data-testid="edge-detail"><b>{edge.source} → {edge.target}</b><span>{edge.kind === 'positive' ? t.edgePositiveRule : t.edgeNegativeRule}</span>{source && target ? <small>{t.edgeCurrent}: {source.capacity} → {target.capacity}{projected !== null ? ` · ${t.edgeProjection}: ${projected ? t.edgeActive : t.edgeInactive} · ${t.edgeAtSource} ${projectedCapacity}` : ''}</small> : <small>{t.edgePrivateDetail}</small>}</div>;
    })()}
  </div>;
}
function Feed({ feed, t }: { feed: string[]; t: Texts }) {
  return feed.length ? <div className="feed-list">{feed.map((item, i) => <div className="feed-row" key={`${i}-${item}`}><span className="feed-time">LOG / {String(i + 1).padStart(2, '0')}</span><p>{item}</p></div>)}</div> : <div className="empty-state"><Radio size={18} /><b>{t.noData}</b></div>;
}
function Credentials({ credentials, t }: { credentials: Credential[]; t: Texts }) {
  const [copied, setCopied] = useState('');
  if (!credentials.length) return <p className="subtle-copy">Newly issued credentials appear here once. Share each privately with its assigned seat.</p>;
  return <div className="credential-list">{credentials.map((item) => <div className="credential-row" key={`${item.teamId}-${item.seat}`}><span><b>{item.teamId}</b><small>SEAT {item.seat}</small></span><code>{item.credential}</code><button onClick={() => { void navigator.clipboard?.writeText(item.credential); setCopied(`${item.teamId}-${item.seat}`); }} aria-label={`Copy ${item.teamId} seat ${item.seat}`} data-testid={`button-copy-credential-${item.seat}`}><Clipboard size={14} />{copied === `${item.teamId}-${item.seat}` ? t.copied : t.copy}</button></div>)}</div>;
}
function exportRoomCsv(workspace: Workspace) {
  const lines = [['record', 'round', 'team_id', 'team', 'gc', 'branch_id', 'branch', 'capacity', 'collapsed']];
  for (const team of workspace.teams) {
    const branches = workspace.branches.filter((branch) => branch.teamId === team.id);
    if (!branches.length) {
      lines.push(['team', String(workspace.room.currentRound), team.id, team.name, String(team.gc ?? ''), '', '', '', '']);
    } else {
      for (const branch of branches) {
        lines.push(['branch', String(workspace.room.currentRound), team.id, team.name, String(team.gc ?? ''), branch.id, branch.name, String(branch.capacity), String(branch.collapsed)]);
      }
    }
  }
  const csv = lines.map((row) => row.map((value) => {
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `eotw-${workspace.room.code}-round-${workspace.room.currentRound}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
function WorkspacePage({ roomId }: { roomId: string }) {
  const { lang, t, toggle } = useLang();
  const { data, isLoading, isError, refetch } = useGetRoomWorkspace(roomId, { query: { queryKey: getGetRoomWorkspaceQueryKey(roomId), refetchInterval: 5000 } });
  const issue = useIssueJoinCredentials();
  const control = useControlRoom();
  const resolve = useResolveRoomRound();
  const createCheckpoint = useCreateRoomCheckpoint();
  const restoreCheckpoint = useRestoreRoomCheckpoint();
  const submit = useSubmitTeamDecision();
  const count = 11;
  const [phase, setPhase] = useState<keyof typeof SubmissionInputPhase>('assistance');
  const [requestBranchId, setRequestBranchId] = useState('');
  const [branchTargets, setBranchTargets] = useState<Record<string, number>>({});
  const [aidToTeamId, setAidToTeamId] = useState('');
  const [aidAmount, setAidAmount] = useState(0);
  const [error, setError] = useState('');
  const [newCredentials, setNewCredentials] = useState<Credential[]>([]);
  const [draftDirty, setDraftDirty] = useState(false);
  const queryClient = useQueryClient();
  const current = data as Workspace | undefined;
  const ownTeam = current?.teams.find((team) => team.id === current.myTeamId);
  useEffect(() => {
    if (!current || draftDirty) return;
    const saved = current.privateDraft?.[phase] as { payload?: unknown } | undefined;
    const savedPayload = saved?.payload as Record<string, unknown> | undefined;
    if (phase === 'assistance') {
      setRequestBranchId(typeof savedPayload?.requestBranchId === 'string' ? savedPayload.requestBranchId : '');
    } else {
      const investments = Array.isArray(savedPayload?.investments) ? savedPayload.investments as Array<{ branchId: string; capacity: number }> : [];
      setBranchTargets(Object.fromEntries(investments.map((item) => [item.branchId, item.capacity])));
      setAidToTeamId(typeof savedPayload?.aidToTeamId === 'string' ? savedPayload.aidToTeamId : '');
      setAidAmount(typeof savedPayload?.aidAmount === 'number' ? savedPayload.aidAmount : 0);
    }
  }, [current?.privateDraft, draftDirty, phase]);
  const actions = current?.isTeacher ? (
    current.room.status === 'lobby' ? ['start', 'end'] : current.room.status === 'active' ? ['pause', 'resolve', 'end'] : current.room.status === 'paused' ? ['reopen', 'end'] : []
  ) : [];
  const refreshCache = () => queryClient.invalidateQueries({ queryKey: getGetRoomWorkspaceQueryKey(roomId) });
  const doControl = (action: string) => {
    setError('');
    control.mutate({ roomId, data: { action: action as typeof RoomControlInputAction[keyof typeof RoomControlInputAction] } }, {
      onSuccess: refreshCache, onError: () => setError(t.requestError),
    });
  };
  const issueCredentials = () => {
    setError('');
    issue.mutate({ roomId, data: { count } }, { onSuccess: (batch) => setNewCredentials(batch.credentials), onError: () => setError(t.requestError) });
  };
  const saveCheckpoint = () => {
    createCheckpoint.mutate({ roomId }, {
      onSuccess: () => { void refreshCache(); },
      onError: () => setError(t.requestError),
    });
  };
  const restoreSavedCheckpoint = (checkpointId: number) => {
    if (!window.confirm(t.restoreConfirm)) return;
    restoreCheckpoint.mutate({ roomId, checkpointId }, {
      onSuccess: (workspace) => queryClient.setQueryData(getGetRoomWorkspaceQueryKey(roomId), workspace),
      onError: () => setError(t.requestError),
    });
  };
  const sendSubmission = (event: FormEvent, submitted = true) => {
    event.preventDefault(); setError('');
    const parsed: Record<string, unknown> = phase === 'assistance'
      ? { requestBranchId: requestBranchId || null }
      : {
          investments: current?.branches
            .map((branch) => ({ branchId: branch.id, capacity: branchTargets[branch.id] ?? branch.capacity }))
            .filter((item) => item.capacity > (current?.branches.find((branch) => branch.id === item.branchId)?.capacity ?? 0)),
          aidToTeamId: aidToTeamId || null,
          aidAmount: aidToTeamId ? aidAmount : 0,
        };
    submit.mutate({ roomId, data: { phase: SubmissionInputPhase[phase], idempotencyKey: `web-${crypto.randomUUID()}`, submitted, payload: parsed } }, {
      onSuccess: (workspace) => {
        queryClient.setQueryData(getGetRoomWorkspaceQueryKey(roomId), workspace);
        setDraftDirty(false);
      },
      onError: () => setError(t.requestError),
    });
  };
  if (isLoading) return <Shell lang={lang} toggle={toggle} title={t.loading}><div className="skeleton-grid"><div /><div /><div /></div></Shell>;
  if (isError || !current) return <Shell lang={lang} toggle={toggle} title={t.notFound}><Alert retry={() => void refetch()}>{t.notFound}</Alert></Shell>;
  return <Shell lang={lang} toggle={toggle} title={current.room.title} eyebrow={`ROOM / ${current.room.code} / ${current.room.difficulty}`}>
    {error && <Alert>{error}</Alert>}
    {current.isTeacher && <div className="beta-disclaimer teacher-beta-note"><ShieldCheck size={16} /><div><b>{t.provisional}</b><span>{t.teacherIncomplete}</span></div><Link href="/library">{lang === 'en' ? 'Review rule status' : '查看規則狀態'}</Link></div>}
    <div className="room-meta-bar"><div><span>{t.status}</span><StatusTag status={current.room.status} /></div><div><span>{t.round}</span><b>{String(current.room.currentRound).padStart(2, '0')} <small>/ 06</small></b></div><div><span>ROOM CODE</span><b className="mono-text">{current.room.code}</b></div><div className="sync-indicator"><span className="live-dot" />{t.refreshing}</div><button className="icon-button" onClick={() => void refetch()} aria-label="Refresh room"><RefreshCw size={15} /></button></div>
    <div className="workspace-grid">
      <section className="panel teams-panel"><PanelHead index="01" title={t.teams} side={`${current.teams.length} / 06`} /><TeamGrid teams={current.teams} t={t} /></section>
      <section className="panel map-panel"><PanelHead index="02" title={t.branches} side={`${current.branches.length} SYSTEMS`} /><SystemsMap data={current} t={t} /></section>
      <section className="panel feed-panel"><PanelHead index="03" title={t.feed} side={<span className="live-label"><i /> LIVE</span>} /><Feed feed={current.feed} t={t} /></section>
      {current.isTeacher && <section className="panel control-panel"><PanelHead index="04" title={t.control} side={<span>TEACHER CONSOLE</span>} />
        <div className="control-actions">{actions.filter((action) => action !== 'resolve').map((action) => <button key={action} onClick={() => doControl(action)} disabled={control.isPending || resolve.isPending} className={action === 'end' ? 'danger-button' : 'outline-button'} data-testid={`button-control-${action}`}>{action === 'start' ? t.start : action === 'pause' ? t.pause : action === 'reopen' ? t.reopen : t.end}</button>)}</div>
        {actions.includes('resolve') && <button className="resolve-button" disabled={resolve.isPending} onClick={() => { setError(''); resolve.mutate({ roomId }, { onSuccess: refreshCache, onError: () => setError(t.requestError) }); }} data-testid="button-resolve-round"><Activity size={15} />{resolve.isPending ? 'Resolving…' : t.resolve}<span>Round {current.room.currentRound}</span></button>}
        <div className="checkpoint-actions"><button className="outline-button" onClick={saveCheckpoint} disabled={createCheckpoint.isPending} data-testid="button-create-checkpoint">{createCheckpoint.isPending ? t.saving : t.saveCheckpoint}</button><button className="outline-button" onClick={() => exportRoomCsv(current)} data-testid="button-export-csv">{t.exportCsv}</button></div>
        {current.checkpoints.length > 0 && <div className="checkpoint-list">{current.checkpoints.map((checkpoint) => <div key={checkpoint.id}><span>{t.checkpoint} #{checkpoint.id} · {t.round} {checkpoint.currentRound} · {checkpoint.roomStatus === 'active' ? t.active : checkpoint.roomStatus === 'paused' ? t.paused : checkpoint.roomStatus === 'ended' ? t.ended : t.lobby}</span><button className="text-button" onClick={() => restoreSavedCheckpoint(checkpoint.id)} disabled={restoreCheckpoint.isPending} data-testid={`button-restore-checkpoint-${checkpoint.id}`}>{t.restore}</button></div>)}</div>}
      </section>}
      {current.isTeacher && <section className="panel credential-panel"><PanelHead index="05" title={t.credentials} side="PRIVATE" />
        <div className="issue-controls"><span className="subtle-copy">{t.seats}: 11 fixed seats</span><button className="outline-button" onClick={issueCredentials} disabled={issue.isPending} data-testid="button-issue-credentials">{issue.isPending ? 'Issuing…' : t.issue}<Plus size={14} /></button></div>
        <p className="credential-warning">{t.credentialWarning}</p>
        <Credentials credentials={[...current.pendingCredentials, ...newCredentials]} t={t} />
      </section>}
      {!current.isTeacher && <section className="panel private-panel"><PanelHead index="04" title={`${t.private}${ownTeam ? ` / ${ownTeam.name}` : ''}`} side={<span><LockKeyhole size={12} /> PRIVATE</span>} />
        <p className="private-note">{t.mapNote}</p>
        <form onSubmit={(event) => {
          const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          sendSubmission(event, submitter?.value !== 'draft');
        }} className="decision-form"><label>{t.phase}<select value={phase} onChange={(e) => { setDraftDirty(false); setPhase(e.target.value as keyof typeof SubmissionInputPhase); }} data-testid="select-submission-phase"><option value="assistance">{t.assistanceRequest}</option><option value="decision">{t.finalDecision}</option></select></label>
          {phase === 'assistance' ? <label>{t.assistanceFor}<select value={requestBranchId} onChange={(e) => { setRequestBranchId(e.target.value); setDraftDirty(true); }} data-testid="select-assistance-branch"><option value="">{t.noAssistance}</option>{current.branches.map((branch) => <option value={branch.id} key={branch.id}>{branch.id} · {branch.name}</option>)}</select></label> : <>
            <div className="investment-list"><b>{t.branchTargets}</b>{current.branches.map((branch) => <label key={branch.id} className="investment-row"><span><b>{branch.id}</b>{branch.name}</span><small>{t.current} {branch.capacity}</small><input type="number" min={branch.capacity} max={10} step={1} value={branchTargets[branch.id] ?? branch.capacity} disabled={branch.collapsed} onChange={(e) => { setBranchTargets((prev) => ({ ...prev, [branch.id]: Number(e.target.value) })); setDraftDirty(true); }} data-testid={`input-capacity-${branch.id}`} /></label>)}</div>
            <label>{t.sendAid}<select value={aidToTeamId} onChange={(e) => { setAidToTeamId(e.target.value); setDraftDirty(true); }} data-testid="select-aid-recipient"><option value="">{t.noTransfer}</option>{current.teams.filter((team) => team.id !== current.myTeamId).map((team) => <option key={team.id} value={team.id}>{team.id} · {team.name}</option>)}</select></label>
            <label>{t.gcAmount}<input type="number" min={0} step={1} value={aidAmount} disabled={!aidToTeamId} onChange={(e) => { setAidAmount(Math.max(0, Number(e.target.value))); setDraftDirty(true); }} data-testid="input-aid-amount" /></label>
          </>}
          <div className="submission-actions"><button type="submit" value="draft" className="outline-button" disabled={submit.isPending || current.room.status !== 'active'} data-testid="button-save-team-draft">{t.saveSharedDraft}</button><button type="submit" value="final" className="primary-button" disabled={submit.isPending || !current.canSubmit || current.room.status !== 'active'} data-testid="button-submit-decision">{submit.isPending ? 'Sending…' : t.finalizeSubmission}<ChevronRight size={15} /></button></div><p className="subtle-copy">{current.canSubmit ? t.authorizedSubmitter : t.teammateSubmitter}</p></form>
        {current.privateDraft && <details className="provided-draft"><summary>Server-provided private draft <ChevronDown size={13} /></summary><pre>{JSON.stringify(current.privateDraft, null, 2)}</pre></details>}
      </section>}
    </div>
  </Shell>;
}
function PanelHead({ index, title, side }: { index: string; title: string; side: ReactNode }) {
  return <div className="panel-heading"><div><span>{index}</span><h2>{title}</h2></div><small>{side}</small></div>;
}
function ProjectorPage({ roomCode }: { roomCode: string }) {
  const { lang, t, toggle } = useLang();
  const { data, isLoading, isError, refetch } = useGetPublicRoom(roomCode, { query: { queryKey: getGetPublicRoomQueryKey(roomCode), refetchInterval: 3500 } });
  if (isLoading) return <div className="projector-shell"><Header lang={lang} toggle={toggle} /><div className="projector-center">{t.loading}</div></div>;
  if (isError || !data) return <div className="projector-shell"><Header lang={lang} toggle={toggle} /><main className="projector-center"><Alert retry={() => void refetch()}>{t.notFound}</Alert></main></div>;
  const state = data as PublicRoom;
  return <div className="projector-shell"><Header lang={lang} toggle={toggle}><span className="beta-chip"><i /> {t.public}</span></Header><main className="projector-content">
    <div className="projector-title"><div><div className="eyebrow">LIVE CLASSROOM FEED / {state.room.code}</div><h1>{state.room.title}</h1><p>{t.mapNote}</p></div><div className="projector-round"><span>{t.round}</span><strong>{String(state.room.currentRound).padStart(2, '0')}</strong><StatusTag status={state.room.status} /></div></div>
     <section className="projector-teams"><PanelHead index="01" title={t.allTeams} side={`${state.teams.length} TEAMS`} /><div className="projector-team-grid">{state.teams.map((team, i) => <article className="projector-team" key={team.id} data-testid={`public-team-${team.id}`}><div className="projector-team-head"><span>TEAM / {String(i + 1).padStart(2, '0')}</span><span className={team.submitted ? 'public-submitted' : ''}>{team.submitted ? 'SUBMITTED' : 'IN PROGRESS'}</span></div><h2>{team.name}</h2><div className="public-stats"><span><small>GC</small><b>{team.gc ?? '—'}</b></span><span><small>{t.members.toUpperCase()}</small><b>{team.members}</b></span></div><div className="public-branches">{state.branches.filter((branch) => branch.teamId === team.id).map((branch) => <div key={branch.id}><span>{branch.name}</span><small>{t.capacity} {branch.capacity}</small></div>)}</div></article>)}</div></section>
    <div className="projector-lower"><section className="panel"><PanelHead index="02" title={t.branches} side={`${state.edges.length} LINKS`} /><SystemsMap data={state} t={t} /></section><section className="panel"><PanelHead index="03" title={t.feed} side={<span className="live-label"><i /> LIVE</span>} /><Feed feed={state.feed} t={t} /></section></div>
    <div className="projector-footer"><span><ShieldCheck size={15} /> PUBLIC DATA ONLY</span><span>{t.disclaimer}</span><button onClick={() => void refetch()} className="icon-button" aria-label="Refresh public display"><RefreshCw size={14} /></button></div>
  </main></div>;
}
function LibraryPage() {
  const { lang, t, toggle } = useLang();
  const [tab, setTab] = useState('briefing');
  const { data: catalog, isLoading: catalogLoading, isError: catalogError } = useGetReferenceCatalog({
    query: { queryKey: getGetReferenceCatalogQueryKey(), staleTime: 60_000 },
  });
  const entries = useMemo(() => ({
    briefing: lang === 'en' ? ['This is a classroom decision exercise. Teams share consequences, not private discussion.', 'The room state shown here is supplied by the game service. No outcome beyond available data is implied.', 'Rules, balance, and resolution behavior are provisional in this private beta.'] : ['這是一項課堂決策練習。各隊共享後果，但不共享私人討論。', '此處房間狀態由遊戲服務提供，不推測資料以外的結果。', '私人測試版中的規則、平衡與結算行為均為暫定。'],
    systems: lang === 'en' ? ['Branches and directed edges are shown exactly as supplied by the room state.', 'Positive and negative describe edge kinds only; they are not a prediction or a score.', 'Capacity is displayed as provided. This reference does not define how it is used.'] : ['系統分支與有向連結依房間狀態原樣顯示。', '正向與負向僅代表連結種類，不代表預測或分數。', '容量數值依資料顯示；本資料庫不定義其用途。'],
    privacy: lang === 'en' ? ['Teacher workspace and team workspace are authorized views.', 'Projector view uses the public-room endpoint and contains only public fields.', 'Credentials are one-time access secrets. Share each only with its assigned participant.', 'Never display private drafts or credentials on a projector.'] : ['教師與隊伍工作區為授權頁面。', '投影畫面使用公開房間端點，僅包含公開欄位。', '憑證是一次性存取密鑰，只提供給指定參與者。', '請勿在投影畫面顯示私人草稿或憑證。'],
  }), [lang]);
  const tabs = [{ id: 'briefing', label: lang === 'en' ? 'Briefing' : '任務簡報' }, { id: 'systems', label: lang === 'en' ? 'Systems map' : '系統地圖' }, { id: 'privacy', label: lang === 'en' ? 'Privacy protocol' : '隱私規範' }];
  return <Shell lang={lang} toggle={toggle} title={t.library} eyebrow="REFERENCE / BILINGUAL">
    <div className="library-intro"><div className="eyebrow">FIELD GUIDE / 01—03</div><p>{lang === 'en' ? 'A clear record of what this beta does — and what it does not claim.' : '清楚記錄此測試版的功能範圍，以及不做的承諾。'}</p></div>
    <div className="library-layout"><nav className="library-tabs" aria-label={t.library}>{tabs.map((item, index) => <button className={tab === item.id ? 'selected' : ''} key={item.id} onClick={() => setTab(item.id)} data-testid={`button-library-${item.id}`}><span>0{index + 1}</span>{item.label}<ChevronRight size={14} /></button>)}</nav><article className="library-article"><div className="eyebrow">{tabs.find((item) => item.id === tab)?.label} / REFERENCE</div><h2>{tab === 'briefing' ? (lang === 'en' ? 'The situation is shared.' : '共享情勢。') : tab === 'systems' ? (lang === 'en' ? 'Read the map as data.' : '以資料閱讀地圖。') : (lang === 'en' ? 'Private by design.' : '以隱私為先。')}</h2><div className="library-copy">{entries[tab as keyof typeof entries].map((text, i) => <div className="library-point" key={text}><span>0{i + 1}</span><p>{text}</p></div>)}</div><div className="beta-disclaimer"><ShieldCheck size={16} /><div><b>{t.provisional}</b><span>{t.disclaimer}</span></div></div></article></div>
     <section className="reference-catalog" aria-label="Rules and source library">
       <div className="reference-title"><div className="eyebrow">VERIFIED CATALOG / LIVE CONFIGURATION</div><h2>{lang === 'en' ? 'Rules and sources' : '規則與來源'}</h2><p>{lang === 'en' ? 'Game values are shown as supplied. Missing evidence and unfinished rules stay clearly marked.' : '遊戲數值依提供內容呈現；缺少證據或尚未完成的規則會清楚標示。'}</p></div>
       {catalogLoading && <div className="empty-state">{t.loading}</div>}
       {catalogError && <Alert>{lang === 'en' ? 'Reference data could not be loaded.' : '無法載入參考資料。'}</Alert>}
       {catalog && <>
         <section className="reference-block"><div className="eyebrow">01 / OFFICIAL GOAL LINKS</div><h3>{lang === 'en' ? 'Sustainable Development Goals' : '永續發展目標'}</h3><div className="goal-grid">{catalog.goals.map((goal) => <a href={goal.url} target="_blank" rel="noreferrer" className="goal-link" key={goal.number} data-testid={`link-sdg-${goal.number}`}><span>{String(goal.number).padStart(2, '0')}</span><b>{lang === 'zh' ? goal.nameZh : goal.name}</b><ExternalLink size={13} /></a>)}</div><p className="source-note">{lang === 'en' ? 'Links open official UN goal pages. The app does not claim independent verification of statistics or target evidence.' : '連結至聯合國官方目標頁面。本應用程式不宣稱已獨立驗證統計數據或目標證據。'}</p></section>
         <section className="reference-block"><div className="eyebrow">02 / SIX SYSTEMS · 24 BRANCHES</div><h3>{lang === 'en' ? 'Branch parameters' : '分支參數'}</h3><div className="reference-branch-grid">{catalog.branches.map((branch) => <article className="reference-branch" key={branch.id}><code>{branch.id}</code><b>{branch.name}</b><span>{branch.teamId} / {lang === 'en' ? 'standard decay' : '標準衰減'} {branch.standardDecay}</span></article>)}</div></section>
         <section className="reference-block"><div className="eyebrow">03 / DIRECTED SYSTEM LINKS</div><h3>{lang === 'en' ? 'Synergies and dependencies' : '協同與依賴關係'}</h3><div className="reference-edge-list">{catalog.edges.map((edge, index) => <div key={`${edge.source}-${edge.target}-${edge.kind}-${index}`}><code>{edge.source}</code><span className={edge.kind}>{edge.kind === 'positive' ? '→ +' : '→ −'}</span><code>{edge.target}</code><small>{edge.kind === 'positive' ? (lang === 'en' ? 'synergy' : '協同') : (lang === 'en' ? 'dependency' : '依賴')}</small></div>)}</div></section>
         <section className="reference-block"><div className="eyebrow">04 / DIFFICULTY & ECONOMY</div><h3>{lang === 'en' ? 'Starting budgets and curves' : '初始預算與曲線'}</h3><div className="difficulty-grid">{Object.entries(catalog.difficulties).map(([name, values]) => <article className="difficulty-card" key={name}><b>{name}</b><span>START {values.startingGc} GC</span><span>INCOME {values.income} / ROUND</span><span>RESERVE {values.reserveCap} GC</span><span>CLOCK {values.minutes} MIN</span></article>)}</div><div className="curve-grid"><div><h4>Capacity → GC cumulative cost</h4><p>{catalog.gcCost.map((cost, index) => `${index}: ${cost}`).join(' · ')}</p></div><div><h4>Capacity → raw GDS points</h4><p>{catalog.gdsPoints.map((points, index) => `${index}: ${points}`).join(' · ')}</p></div></div><p className="source-note">{lang === 'en' ? 'Raw points are shown separately. The final composite GDS formula is pending.' : '原始點數分開呈現；最終綜合 GDS 公式尚未完成。'}</p></section>
         <section className="reference-block"><div className="eyebrow">05 / PERKS & CHANCE CARDS</div><h3>{lang === 'en' ? 'Configured and provisional rules' : '已設定與暫定規則'}</h3><div className="perk-grid">{catalog.perks.map((perk) => <article className={`perk-card ${perk.status}`} key={perk.tier}><div><b>{perk.tier}</b><span>{perk.status === 'configured' ? (lang === 'en' ? 'RULE CONFIGURED' : '規則已設定') : (lang === 'en' ? 'PROVISIONAL' : '暫定')}</span></div><p>{perk.unlockRule}</p><p>{perk.effect}</p><small>{lang === 'en' ? 'Cost' : '成本'}: {perk.cost}</small></article>)}</div><div className="chance-status"><b>{lang === 'en' ? 'Chance-card catalog' : '機會卡目錄'}</b><span>{catalog.chanceCards.configured} / {catalog.chanceCards.expected} {lang === 'en' ? 'cards configured' : '張卡已設定'}</span><div className="chance-probabilities">{(lang === 'en' ? ['Opportunity', 'Moderate', 'Medium', 'Hard', 'Development dilemma', 'Emergency dilemma'] : ['機會', '中度', '中等', '困難', '發展兩難', '緊急兩難']).map((label, index) => <span key={label}>{label} <b>{catalog.chanceCards.probabilities[index]}%</b></span>)}</div><p>{catalog.chanceCards.explanation}</p></div><p className="source-note">{lang === 'en' ? 'No sourced Taiwan cases are included yet. Do not interpret blank evidence fields as verified claims.' : '目前尚無具來源的台灣案例。空白證據欄位不代表已驗證的主張。'}</p></section>
         <section className="reference-block incomplete-list"><div className="eyebrow">06 / INCOMPLETE ITEMS</div><h3>{lang === 'en' ? 'What is not final yet' : '尚未定稿項目'}</h3>{catalog.provisionalRules.map((rule) => <p key={rule}><CircleAlert size={14} />{rule}</p>)}</section>
       </>}
     </section>
   </Shell>;
}
function SandboxPage() {
  const { lang, t, toggle } = useLang();
  const [difficulty, setDifficulty] = useState<keyof typeof Difficulty>('Beginner');
  const [round, setRound] = useState(0);
  const [seed, setSeed] = useState('EOTW-2030');
  const simulate = useSimulateSandbox();
  const result = simulate.data as SandboxSimulation | undefined;
  const run = (event: FormEvent) => {
    event.preventDefault();
    simulate.mutate({ data: { difficulty: difficulty as (typeof Difficulty)[keyof typeof Difficulty], round, seed } });
  };
  return <Shell lang={lang} toggle={toggle} title={t.demo} eyebrow="SERVER ENGINE / DETERMINISTIC BOT SIMULATION">
    <div className="sandbox-banner"><Activity size={18} /><div><b>{t.sandboxTitle}</b><p>{t.botRules}</p></div><span>{t.noPersistence}</span></div>
    <form className="sandbox-controls" onSubmit={run}>
      <label>{t.difficulty}<select value={difficulty} onChange={(event) => setDifficulty(event.target.value as keyof typeof Difficulty)}>{Object.values(Difficulty).map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label>{t.sandboxRound}<select value={round} onChange={(event) => setRound(Number(event.target.value))}>{Array.from({ length: 7 }, (_, index) => <option key={index} value={index}>{index === 0 ? 'R0' : `R${index}`}</option>)}</select></label>
      <label>{t.sandboxSeed}<input value={seed} maxLength={80} onChange={(event) => setSeed(event.target.value)} required /></label>
      <button className="primary-button" disabled={simulate.isPending} data-testid="button-run-sandbox">{simulate.isPending ? t.loading : t.runBots}<ChevronRight size={15} /></button>
    </form>
    {simulate.isError && <Alert>{t.requestError}</Alert>}
    {result ? <><div className="sandbox-result-head"><div><b>{t.rawGds}: {result.rawGdsPoints}</b><span>{result.difficulty} · R{result.round} · seed {result.seed}</span></div></div><div className="workspace-grid"><section className="panel"><PanelHead index="01" title={t.teams} side={t.allTeams} /><TeamGrid teams={result.teams} t={t} /></section><section className="panel"><PanelHead index="02" title={t.branches} side={`${result.edges.length} LINKS`} /><SystemsMap data={result} t={t} /></section><section className="panel"><PanelHead index="03" title={t.botPlans} side={`R${result.round}`} /><div className="bot-plan-list">{result.plans.map((plan) => <div key={plan.teamId}><b>{plan.teamId}</b><span>{plan.branchId} → {plan.targetCapacity}</span><small>{plan.cost} GC</small></div>)}</div><Feed feed={result.feed} t={t} /></section></div></> : <div className="empty-state sandbox-empty"><Activity size={22} /><b>{lang === 'en' ? 'Run a seeded simulation to inspect the server engine.' : '執行種子模擬以檢視伺服器引擎結果。'}</b></div>}
  </Shell>;
}
function NotFound() {
  const { lang, toggle } = useLang();
  return <Shell lang={lang} toggle={toggle} title="Signal not found" eyebrow="404 / ROUTE NOT FOUND"><div className="empty-state"><CircleAlert size={22} /><b>This path is outside the response network.</b><Link href="/" className="primary-button">Return to entry <ChevronRight size={15} /></Link></div></Shell>;
}
function RouterContent() {
  const { signOut } = useClerk();
  return <><ClerkInvalidator /><div className="account-exit"><Show when="signed-in"><button onClick={() => signOut({ redirectUrl: basePath || '/' })} title="Sign out" aria-label="Sign out"><LogOut size={15} /></button></Show></div><Switch>
    <Route path="/" component={HomePage} />
    <Route path="/sign-in/*?" component={() => <AuthPage mode="in" />} />
    <Route path="/sign-up/*?" component={() => <AuthPage mode="up" />} />
    <Route path="/room/:roomId">{(params) => <WorkspacePage roomId={params.roomId} />}</Route>
    <Route path="/projector/:roomCode">{(params) => <ProjectorPage roomCode={params.roomCode} />}</Route>
    <Route path="/library" component={LibraryPage} />
    <Route path="/sandbox" component={SandboxPage} />
    <Route component={NotFound} />
  </Switch></>;
}
function App() {
  return <WouterRouter base={basePath}><ProviderRoutes /></WouterRouter>;
}
function ProviderRoutes() {
  const [, setLocation] = useLocation();
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={appearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{
    signIn: { start: { title: 'Welcome back, commander', subtitle: 'Re-enter the response network.' } },
    signUp: { start: { title: 'Join the response network', subtitle: 'Create an account to host classroom simulations.' } },
  }} routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}>
    <QueryClientProvider client={queryClient}><RouterContent /></QueryClientProvider>
  </ClerkProvider>;
}
export default App;
