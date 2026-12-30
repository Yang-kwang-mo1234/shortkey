# Shortkey 맥 버전 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 어느 앱에서든 사용자가 지정한 키를 누르면 맥 단축키 118개를 보고 검색할 수 있는 메뉴 막대 앱을 만든다.

**Architecture:** 화면(TypeScript)은 데이터, 검색, 순서, 키 규칙을 순수 함수로 맡고, Rust는 여는 키 등록, 설정 저장, 창과 메뉴 막대를 맡는다. 맥 전용 코드는 `platform/macos.rs`에만 둔다. 목록 창은 미리 만들어 숨겨 두고 여닫는다.

**Tech Stack:** Tauri 2, Rust, TypeScript, Vite, Vitest(jsdom), `tauri-nspanel`, Tauri 플러그인(global-shortcut, autostart, single-instance)

**Spec:** [docs/superpowers/specs/2026-12-30-shortkey-mac-design.md](../specs/2026-12-30-shortkey-mac-design.md)

## Global Constraints

- macOS 15 이상. `bundle.macOS.minimumSystemVersion`은 `"15.0"`.
- 화면 프레임워크를 쓰지 않는다. 화면 문구는 한국어로 쓴다.
- 앱은 네트워크를 쓰지 않고 키 입력을 기록하지 않는다.
- 여는 키 기본값은 `⌃⌥K`, 저장 형식은 `"Control+Alt+KeyK"`.
- 식별자는 `dev.shortkey.desktop`, 앱 이름은 `Shortkey`.
- 의존성 버전은 lock 파일로 고정한다. `tauri-nspanel`은 git 커밋 해시(`rev`)로 고정한다.
- 첨부 이미지의 디자인을 그대로 옮기지 않는다.
- `git commit`은 사용자 허용을 받아야 한다. 다른 명령과 묶지 않고 단독으로 실행하며, 거절되면 다시 시도하지 않고 보고한다.

## Review Focus

1. 한글 입력 상태에서 여는 키를 지정하거나 누른다 → 영문 상태와 똑같이 동작한다. (Task 3, 7)
2. 새 키를 기다리는 중에 설정 창을 닫는다 → 기존 여는 키가 다시 동작한다. (Task 5)
3. 새 키를 기다리는 중에 ⌘Q나 ⌘W를 누른다 → 앱이 꺼지거나 창이 닫히지 않고 거절 이유가 나온다. (Task 3, 7)
4. 한글을 조합하다가 esc를 누른다 → 조합만 취소되고 창은 남는다. (Task 6)
5. 여는 키를 누른 채로 있거나 연달아 누른다 → 누를 때마다 한 번만 열리거나 닫힌다. (Task 5)

## 파일 구성

| 파일 | 맡는 일 |
|---|---|
| `index.html`, `src/panel/main.ts`, `src/panel/view.ts` | 목록 창 |
| `settings.html`, `src/settings/main.ts`, `src/settings/view.ts` | 설정 창 |
| `src/data/types.ts`, `src/data/index.ts` | 데이터 형식과 불러오기 |
| `src/data/macos-recommended.json`, `src/data/macos-basic.json` | 추천 20, 맥 기본 98 |
| `src/search.ts`, `src/order.ts`, `src/keys.ts` | 검색, 순서, 키 표시와 규칙 |
| `src/bridge.ts` | Rust 명령과 이벤트 호출을 한곳에 모음 |
| `src/styles.css` | 두 창이 함께 쓰는 모양 |
| `src-tauri/src/lib.rs` | 앱 조립과 명령 등록 |
| `src-tauri/src/settings.rs`, `hotkey.rs`, `tray.rs` | 설정 저장, 여는 키, 메뉴 막대 |
| `src-tauri/src/platform/mod.rs`, `macos.rs` | 운영체제별 창 처리 |

---

## 진행 상황

- Task 2~4를 Task 1보다 먼저 끝냈다. 맥이 없는 환경에서 만들었고, 작업 브랜치는 `main-a1bxyi`다.
- Task 1에서 달라지는 점: 문서 커밋과 브랜치 만들기는 건너뛴다. `package.json`, `tsconfig.json`, `.gitignore`, `vitest.config.ts`가 이미 있으므로 템플릿으로 덮어쓰지 말고 합친다.
- 맥에서 확인할 것: `fn ⌃ R`과 `fn ⌃ ⇧ 화살표`가 macOS 15에서도 동작하는지. Apple의 macOS 15용 문서를 열지 못해 확인하지 못했다.

---

### Task 1: 프로젝트 뼈대와 창 띄우기 위험 확인

가장 불확실한 부분을 먼저 확인한다. 여기서 막히면 다음으로 넘어가지 않는다.

**Files:**
- Create: Tauri `vanilla-ts` 템플릿 파일, `vitest.config.ts`, `src-tauri/src/platform/mod.rs`, `src-tauri/src/platform/macos.rs`
- Modify: `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `package.json`

**Interfaces:**
- Produces (`platform/mod.rs`가 `macos.rs`의 것을 그대로 내보냄):
  - `fn setup_panel(app: &tauri::AppHandle) -> tauri::Result<()>`
  - `fn show_panel(app: &tauri::AppHandle) -> tauri::Result<()>`
  - `fn hide_panel(app: &tauri::AppHandle) -> tauri::Result<()>`
  - `fn is_panel_visible(app: &tauri::AppHandle) -> bool`
  - `fn frontmost_bundle_id() -> Option<String>`
- 목록 창의 label은 `panel`.

- [ ] **Step 1: 기준 커밋과 작업 브랜치를 만든다.** 저장소에 커밋이 없으므로 `main`에 `docs/`를 먼저 커밋한다(`git commit -m "docs: add design and plan"`). 그다음 `git switch -c feat/mac-app`.
- [ ] **Step 2: 스크래치 폴더에 템플릿을 만들고 프로젝트로 복사한다.** `npm create tauri-app@latest shortkey -- --template vanilla-ts --manager npm --identifier dev.shortkey.desktop`. 기존 `docs/`와 `.git/`은 건드리지 않는다. 예제 코드(greet, 로고)는 지운다.
- [ ] **Step 3: 의존성을 넣는다.** npm: `vitest`, `jsdom`(dev). Rust: `tauri-plugin-global-shortcut`, `tauri-nspanel`(v2용 브랜치의 현재 커밋을 `rev`로), `objc2-app-kit`. `package.json`에 `"test": "vitest run"`을 넣는다. `tauri-nspanel`의 API 이름은 고정한 커밋의 README와 예제에서 확인한다.
- [ ] **Step 4: `panel` 창을 설정한다.** 900×640, 테두리 없음, 크기 조절 없음, 처음에는 숨김, 작업 표시줄에 표시 안 함. 앱은 `ActivationPolicy::Accessory`로 실행한다.
- [ ] **Step 5: 위 Interfaces의 함수를 구현한다.** 패널은 앱을 활성화하지 않으면서 키 입력을 받고(non-activating, can become key), 모든 Space와 전체 화면 위에 뜬다. `show_panel`은 마우스가 있는 모니터의 작업 영역 가운데에 놓고, 크기는 작업 영역의 90%를 넘지 않게 줄인다. `frontmost_bundle_id`는 `NSWorkspace`에서 읽는다.
- [ ] **Step 6: 임시로 `Control+Alt+KeyK`를 등록해 `panel`을 여닫고, 검색 칸 하나만 넣는다.**
- [ ] **Step 7: 직접 확인한다.** `npm run tauri dev`

| 확인 | 통과 기준 |
|---|---|
| 일반 창 위 | 뜨고, 검색 칸에 바로 한글이 입력됨 |
| 전체 화면 Safari 위 | 다른 Space로 넘어가지 않고 그 위에 뜸 |
| 닫은 뒤 | 클릭하지 않아도 원래 앱에 글자가 입력됨 |
| 권한 | 손쉬운 사용이나 입력 모니터링 권한 요청이 없음 |

- [ ] **Step 8: 하나라도 실패하면 멈추고 결과와 대안을 `[확인 필요]`로 보고한다.**
- [ ] **Step 9: 커밋한다.** `git commit -m "feat: scaffold Tauri app with overlay panel"`

---

### Task 2: 단축키 데이터

**Files:**
- Create: `src/data/types.ts`, `src/data/index.ts`, `src/data/macos-recommended.json`, `src/data/macos-basic.json`
- Test: `src/data/index.test.ts`

**Interfaces:**
- Produces:

```ts
export type Mod = "fn" | "ctrl" | "alt" | "shift" | "cmd";
export interface Keys { mods: Mod[]; code: string }        // code는 KeyboardEvent.code 값
export interface Shortcut { id: string; keys: Keys; title: string; description: string; keywords: string[] }
export interface Group { id: string; title: string; note?: string; bundleId?: string; items: Shortcut[] }
export interface ShortcutSet { id: "recommended" | "basic"; title: string; groups: Group[] }
export const sets: ShortcutSet[];                          // [추천 20, 맥 기본 98]
```

- [x] **Step 1: 실패하는 테스트를 쓴다.**

```ts
const items = (i: number) => sets[i].groups.flatMap(g => g.items);
test("개수", () => {
  expect(sets.map(s => s.title)).toEqual(["추천 20", "맥 기본 98"]);
  expect(sets[0].groups.map(g => g.items.length)).toEqual([4, 4, 4, 4, 4]);
  expect(sets[1].groups.map(g => g.items.length)).toEqual([16, 9, 9, 15, 30, 19]);
});
test("고유 이름과 빈 값", () => {
  const all = [...items(0), ...items(1)];
  expect(new Set(all.map(s => s.id)).size).toBe(118);
  for (const s of all) { expect(s.title.trim()).not.toBe(""); expect(s.keys.code).not.toBe(""); }
});
test("같은 앱에서 같은 키가 겹치지 않음", () => {
  const sig = sets.flatMap(s => s.groups.flatMap(g =>
    g.items.map(i => `${g.bundleId ?? "*"}|${[...i.keys.mods].sort()}|${i.keys.code}`)));
  expect(new Set(sig).size).toBe(118);
});
test("앱 연결", () => {
  const ids = sets.map(s => s.groups.filter(g => g.bundleId).map(g => g.bundleId));
  expect(ids).toEqual([["com.apple.finder", "com.apple.Safari"], ["com.apple.finder"]]);
});
```

- [x] **Step 2: 실패를 확인한다.** `npm test` → `src/data/index`를 찾을 수 없음
- [x] **Step 3: 데이터를 옮긴다.** 추천 20은 설계 5장의 표, 맥 기본 98은 부록의 표를 순서와 제목 그대로 쓴다. `id`는 `rec-`나 `basic-`으로 시작하는 영문 이름이다. 추천 항목은 설계의 설명을 `description`에 넣고, 기본 항목은 빈 문자열로 둔다. 부록의 묶음 설명("macOS 15부터" 등)은 `note`에 넣는다. `keywords`에는 제목에 없는 말을 1~4개 넣고, 캡처 항목에는 모두 `스크린샷`을 넣는다. `code` 예: `` ` ``는 `Backquote`, ⌫는 `Backspace`, esc는 `Escape`, `,`는 `Comma`, 4는 `Digit4`.
- [x] **Step 4: 통과를 확인한다.** `npm test` → PASS
- [x] **Step 5: 표와 JSON을 한 줄씩 대조한다.** 테스트는 키를 잘못 옮긴 것을 잡지 못한다.
- [x] **Step 6: 커밋한다.** `git commit -m "feat: add macOS shortcut data"`

---

### Task 3: 키 표시와 여는 키 규칙

**Files:**
- Create: `src/keys.ts`
- Test: `src/keys.test.ts`

**Interfaces:**
- Consumes: `Mod`, `Keys`, `sets`
- Produces:

```ts
export function keyLabels(keys: Keys): string[];                 // fn ⌃ ⌥ ⇧ ⌘ 순서, 마지막이 일반 키
export function toAccelerator(keys: Keys): string;               // "Control+Alt+KeyK"
export function fromAccelerator(accelerator: string): Keys;
export type RecordResult =
  | { kind: "pending" }                                          // 조합 키만 눌린 상태
  | { kind: "cancel" }                                           // esc만 누름
  | { kind: "rejected"; reason: string }
  | { kind: "ok"; keys: Keys };
export function readHotkey(e: Pick<KeyboardEvent,
  "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">): RecordResult;
```

- [x] **Step 1: 실패하는 테스트를 쓴다.** `ev(code, ...mods)`는 위 다섯 필드를 채우는 테스트용 함수다.

```ts
test("표시", () => {
  expect(keyLabels({ mods: ["cmd", "alt"], code: "KeyH" })).toEqual(["⌥", "⌘", "H"]);
  expect(keyLabels({ mods: ["ctrl", "fn"], code: "ArrowLeft" })).toEqual(["fn", "⌃", "←"]);
  expect(keyLabels({ mods: [], code: "Space" })).toEqual(["Space"]);
});
test("118개 모두 이름이 있음", () => {
  for (const s of sets.flatMap(x => x.groups.flatMap(g => g.items)))
    expect(keyLabels(s.keys).at(-1)).not.toMatch(/^(Key|Digit|Arrow|Back|Bracket)/);
});
test("저장 형식 왕복", () => {
  const k: Keys = { mods: ["ctrl", "alt"], code: "KeyK" };
  expect(toAccelerator(k)).toBe("Control+Alt+KeyK");
  expect(fromAccelerator("Control+Alt+KeyK")).toEqual(k);
  expect(toAccelerator({ mods: ["shift", "cmd"], code: "F5" })).toBe("Shift+Command+F5");
});
test("입력 판정", () => {
  expect(readHotkey(ev("ControlLeft", "ctrl")).kind).toBe("pending");
  expect(readHotkey(ev("Escape")).kind).toBe("cancel");
  expect(readHotkey(ev("KeyK", "ctrl", "alt"))).toEqual({ kind: "ok", keys: { mods: ["ctrl", "alt"], code: "KeyK" } });
  expect(readHotkey(ev("KeyK", "shift"))).toEqual({ kind: "rejected", reason: "⌘, ⌃, ⌥ 중 하나를 함께 눌러 주세요" });
  expect(readHotkey(ev("KeyQ", "cmd"))).toEqual({ kind: "rejected", reason: "'앱 종료하기'에 쓰는 키예요" });
  expect(readHotkey(ev("Escape", "alt", "cmd")).kind).toBe("rejected");
});
test("한글 입력 상태여도 키 위치로 읽음", () => {
  const e = { ...ev("KeyK", "ctrl", "alt"), key: "ㅏ" };
  expect(readHotkey(e).kind).toBe("ok");
});
```

- [x] **Step 2: 실패를 확인한다.** `npm test -- keys`
- [x] **Step 3: `src/keys.ts`를 구현한다.** 겹침 검사는 `sets` 전체를 조합 키 순서와 상관없이 비교한다. 저장 형식의 순서는 Control, Alt, Shift, Command다.
- [x] **Step 4: 통과를 확인한다.** `npm test -- keys` → PASS
- [x] **Step 5: 커밋한다.** `git commit -m "feat: add key formatting and hotkey rules"`

---

### Task 4: 검색과 순서

**Files:**
- Create: `src/search.ts`, `src/order.ts`
- Test: `src/search.test.ts`, `src/order.test.ts`

**Interfaces:**
- Consumes: `Group`, `ShortcutSet`, `sets`, `keyLabels`
- Produces:

```ts
export function toJamo(text: string): string;
export function searchGroups(sets: ShortcutSet[], query: string): Group[];   // 빈 묶음 제외, 추천이 먼저
export function orderGroups(groups: Group[], bundleId: string | null): Group[];
```

- [x] **Step 1: 실패하는 테스트를 쓴다.** `ids(q)`는 `searchGroups(sets, q)`의 항목 제목을 모은 배열이다.

```ts
test.each([
  ["캡처", "캡처해서 복사"], ["스크린샷", "캡처해서 복사"], ["새폴더", "새 폴더로 묶기"],
  ["MISSION", "Mission Control 열기"], ["⌃⇧⌘4", "캡처해서 복사"],
  ["캡ㅊ", "캡처해서 복사"], ["스클", "캡처해서 복사"],          // 조합 중: 캡처, 스크린샷
])("%s → %s", (q, title) => expect(ids(q)).toContain(title));
test("키 이름", () => expect(ids("command").length).toBeGreaterThan(50));
test("추천이 먼저", () => expect(ids("캡처")[0]).toBe("캡처해서 복사"));
test("결과 없음", () => expect(searchGroups(sets, "없는단축키")).toEqual([]));
test("순서", () => {
  const g = sets[0].groups;
  expect(orderGroups(g, "com.apple.Safari")[0].title).toBe("웹 페이지 볼 때");
  expect(orderGroups(g, "com.apple.finder")[0].title).toBe("파일 정리할 때");
  expect(orderGroups(g, "com.other")).toEqual(g);
  expect(orderGroups(g, null)).toEqual(g);
});
```

- [x] **Step 2: 실패를 확인한다.** `npm test -- search order`
- [x] **Step 3: 구현한다.** `toJamo`는 소문자로 바꾸고 공백을 없앤 뒤 한글을 낱자로 푼다. 초성과 받침은 같은 글자로 맞추고 겹받침과 겹모음은 둘로 나눈다(`ㄳ`→`ㄱㅅ`, `ㅘ`→`ㅗㅏ`). 그래야 `스클`이 `스크린샷`의 앞부분과 맞는다. 제목, 설명, 추가 검색어, 키 기호, 키 이름(`command cmd option alt control ctrl shift fn`)을 각각 `toJamo`로 바꿔 부분 일치로 찾는다.
- [x] **Step 4: 통과를 확인한다.** `npm test` → 전체 PASS
- [x] **Step 5: 커밋한다.** `git commit -m "feat: add search and app-aware ordering"`

---

### Task 5: 설정 저장과 여는 키 등록 (Rust)

**Files:**
- Create: `src-tauri/src/settings.rs`, `src-tauri/src/hotkey.rs`
- Modify: `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`
- Test: 각 파일의 `#[cfg(test)] mod tests`

**Interfaces:**
- Consumes: Task 1의 `platform` 함수
- Produces:

```rust
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings { pub hotkey: String, pub onboarded: bool }   // 기본값 "Control+Alt+KeyK", false
pub fn load(path: &Path) -> Settings;                             // 없거나 손상되면 기본값
pub fn save(path: &Path, s: &Settings) -> std::io::Result<()>;    // 임시 파일에 쓴 뒤 이름 변경

pub enum Mode { Normal, Recording, Confirming }
pub enum Action { TogglePanel, Confirmed, Ignore }
pub fn on_press(mode: &mut Mode) -> Action;
pub trait Registrar { fn register(&mut self, a: &str) -> Result<(), String>; fn unregister(&mut self, a: &str) -> Result<(), String>; }
pub fn replace(r: &mut dyn Registrar, old: &str, new: &str) -> Result<(), String>;
```

- 화면에서 부르는 명령: `get_settings() -> Settings`, `set_hotkey(accelerator: String) -> Result<Settings, String>`, `start_recording()`, `cancel_recording()`, `hide_panel()`, `open_settings()`
- 이벤트: `panel-opened` `{ bundleId: string | null }`, `hotkey-confirmed`, `hotkey-error` `{ message: string }`

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `Fake`는 등록된 키 목록과 "실패할 키"를 가진 테스트용 `Registrar`다.

```rust
#[test] fn missing_or_broken_file_gives_default() {
    assert_eq!(load(&missing), Settings::default());
    std::fs::write(&p, "{broken").unwrap();
    assert_eq!(load(&p).hotkey, "Control+Alt+KeyK");
}
#[test] fn round_trip() { save(&p, &s).unwrap(); assert_eq!(load(&p), s); }
#[test] fn replace_swaps_key() { replace(&mut f, "A", "B").unwrap(); assert_eq!(f.registered, ["B"]); }
#[test] fn replace_same_key_keeps_it() { replace(&mut f, "A", "A").unwrap(); assert_eq!(f.registered, ["A"]); }
#[test] fn failed_replace_keeps_old() { f.fail = Some("B"); assert!(replace(&mut f, "A", "B").is_err()); assert_eq!(f.registered, ["A"]); }
#[test] fn press_depends_on_mode() {
    let mut m = Mode::Normal;     assert!(matches!(on_press(&mut m), Action::TogglePanel));
    let mut m = Mode::Recording;  assert!(matches!(on_press(&mut m), Action::Ignore));
    let mut m = Mode::Confirming; assert!(matches!(on_press(&mut m), Action::Confirmed));
    assert!(matches!(m, Mode::Normal));
}
```

- [ ] **Step 2: 실패를 확인한다.** `cargo test --manifest-path src-tauri/Cargo.toml`
- [ ] **Step 3: `settings.rs`와 `hotkey.rs`를 구현한다.** `replace`는 새 키를 먼저 등록하고, 성공한 뒤에 이전 키를 해제한다.
- [ ] **Step 4: 통과를 확인한다.** 같은 명령 → PASS
- [ ] **Step 5: 앱에 연결한다.**
  - 설정 파일은 `app_config_dir()/settings.json`이다.
  - 플러그인의 `Pressed`에서만 `on_press`를 부르고 `Released`는 무시한다. 키를 누르고 있는 동안의 반복도 무시한다.
  - 앞의 앱은 `show_panel` 전에 읽어 `panel-opened`로 보낸다.
  - `start_recording`은 `Recording`, `set_hotkey` 성공은 `Confirming`, 실패와 `cancel_recording`과 설정 창 닫힘은 `Normal`로 바꾼다.
  - `set_hotkey`에서 저장이 실패하면 이전 키로 되돌리고 오류를 돌려준다.
  - 시작할 때 등록이 실패하면 `hotkey-error`를 보내고 설정 창을 연다(설정 창은 Task 7).
  - 창 두 개에 필요한 권한만 capability에 넣는다.
- [ ] **Step 6: Task 1의 임시 등록을 지우고 `npm run tauri dev`로 확인한다.** `⌃⌥K`를 길게 눌러도 한 번만 열리고, 다시 누르면 닫힌다.
- [ ] **Step 7: 커밋한다.** `git commit -m "feat: add settings storage and configurable hotkey"`

---

### Task 6: 목록 창 화면

**Files:**
- Create: `src/bridge.ts`, `src/panel/view.ts`, `src/panel/main.ts`, `src/styles.css`
- Modify: `index.html`, `src-tauri/src/platform/macos.rs`
- Test: `src/panel/view.test.ts`

**Interfaces:**
- Consumes: `sets`, `searchGroups`, `orderGroups`, `keyLabels`, `fromAccelerator`, Task 5의 명령과 이벤트
- Produces:

```ts
// src/bridge.ts: Rust 호출은 모두 여기로
export interface Settings { hotkey: string; onboarded: boolean }
export const bridge: {
  getSettings(): Promise<Settings>; setHotkey(accelerator: string): Promise<Settings>;
  startRecording(): Promise<void>; cancelRecording(): Promise<void>;
  hidePanel(): Promise<void>; openSettings(): Promise<void>;
  onPanelOpened(cb: (bundleId: string | null) => void): void;
  onHotkeyConfirmed(cb: () => void): void; onHotkeyError(cb: (message: string) => void): void;
};
// src/panel/view.ts
export interface PanelView { reset(bundleId: string | null): void; setHotkey(accelerator: string): void }
export function createPanel(root: HTMLElement, sets: ShortcutSet[],
  on: { close(): void; settings(): void }): PanelView;
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 각 테스트는 `createPanel` 후 `reset(null)`로 시작한다.

| 테스트 | 확인할 것 |
|---|---|
| 처음 상태 | `[data-shortcut]` 20개, 검색 칸에 포커스 |
| 탭 전환 | ⌘2 → 98개, ⌘1 → 20개, 탭 클릭도 같음 |
| 검색 | 맥 기본 탭에서 `캡처해서` 입력 → 추천 항목 1개 |
| 결과 없음 | `찾는 단축키가 없어요` 표시 |
| 검색 지우기 | 보고 있던 탭의 목록으로 돌아감 |
| 다시 열기 | `reset("com.apple.Safari")` → 검색어 비움, 추천 탭, 첫 묶음이 `웹 페이지 볼 때` |
| esc | `close` 1번 호출 |
| 조합 중 esc | `isComposing: true`이거나 `keyCode: 229`면 `close`를 부르지 않음 |
| 여는 키 표시 | `setHotkey("Control+Alt+KeyK")` → 아래쪽에 `⌃⌥K 열고 닫기` |

- [ ] **Step 2: 실패를 확인한다.** `npm test -- panel`
- [ ] **Step 3: `view.ts`와 `bridge.ts`를 구현한다.** 검색은 `input` 이벤트마다 갱신해 조합 중에도 반영한다. 데이터는 `textContent`로만 넣는다. 탭에는 `role="tab"`, 키에는 읽을 수 있는 `aria-label`(예: `Command H`)을 붙인다.
- [ ] **Step 4: 통과를 확인한다.** `npm test` → PASS
- [ ] **Step 5: `main.ts`로 연결하고 모양을 만든다.** 설계 4.1의 배치, 두 열, `prefers-color-scheme`으로 밝은 모드와 어두운 모드. 추천 20은 900×640에서 스크롤이 없어야 한다. 창 바깥 클릭은 패널이 key 상태를 잃을 때 `hide_panel`로 닫는다.
- [ ] **Step 6: `npm run tauri dev`로 확인한다.** 밝은 모드와 어두운 모드, 바깥 클릭, 여는 키로 닫을 때 다시 열리지 않는지, 전체 화면 앱 위, 원래 앱으로 입력이 돌아가는지 본다.
- [ ] **Step 7: 커밋한다.** `git commit -m "feat: add shortcut panel UI"`

---

### Task 7: 설정 창, 메뉴 막대, 자동 실행

**Files:**
- Create: `settings.html`, `src/settings/view.ts`, `src/settings/main.ts`, `src-tauri/src/tray.rs`, `src-tauri/icons/` 아이콘
- Modify: `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `src-tauri/capabilities/default.json`, `src/bridge.ts`, `vite.config.ts`
- Test: `src/settings/view.test.ts`

**Interfaces:**
- Consumes: `bridge`, `readHotkey`, `toAccelerator`, `fromAccelerator`, `keyLabels`
- Produces:
  - `export function createSettings(root: HTMLElement, api: SettingsApi): Promise<void>` (`SettingsApi`는 `bridge`에서 쓰는 부분과 아래 두 함수의 타입)
  - `bridge.getAutostart(): Promise<boolean>`, `bridge.setAutostart(on: boolean): Promise<void>`
  - `pub fn setup_tray(app: &tauri::AppHandle) -> tauri::Result<()>`
- 설정 창의 label은 `settings`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `api`는 `vi.fn()`으로 만든 가짜다.

| 테스트 | 확인할 것 |
|---|---|
| 처음 상태 | 현재 키 `⌃⌥K`, 자동 실행 꺼짐 |
| 변경 클릭 | `startRecording` 호출, `새 키를 누르세요` 표시 |
| 올바른 키 | ⌃⌥J → `setHotkey("Control+Alt+KeyJ")`, `지금 눌러서 확인해 보세요` 표시 |
| 확인 이벤트 | `잘 동작해요` 표시 |
| ⌘Q | `preventDefault` 호출, 거절 이유 표시, `setHotkey`를 부르지 않고 계속 기다림 |
| esc | `cancelRecording` 호출, 기존 키 표시 |
| 적용 실패 | `setHotkey`가 실패하면 이유와 기존 키 표시 |
| 기본값으로 | `setHotkey("Control+Alt+KeyK")` |
| 자동 실행 실패 | 스위치가 원래 상태로 돌아가고 이유 표시 |

- [ ] **Step 2: 실패를 확인한다.** `npm test -- settings`
- [ ] **Step 3: 설정 화면을 구현하고 통과를 확인한다.** `npm test` → PASS
- [ ] **Step 4: Rust 쪽을 연결한다.**
  - `tauri-plugin-autostart`와 `tauri-plugin-single-instance`를 넣는다. 앱을 두 번째로 실행하면 이미 켜진 앱의 목록을 연다.
  - 메뉴 막대 메뉴는 `단축키 보기`, `설정…`, `종료`다. 아이콘은 직접 그린 단색 template 이미지다.
  - 앱 메뉴에는 편집 항목(실행 취소, 오려두기, 복사, 붙여넣기, 모두 선택)만 둔다. 종료와 창 닫기를 넣으면 새 키를 기다릴 때 ⌘Q와 ⌘W가 먼저 처리된다.
  - `onboarded`가 `false`면 시작할 때 설정 창을 열고, 창이 뜨면 `true`로 저장한다. 첫 화면에는 `어디서든 ⌃⌥K를 누르면 단축키가 보여요`를 표시한다.
  - 설정 창을 닫아도 앱은 계속 실행된다.
- [ ] **Step 5: `npm run tauri dev`로 확인한다.** 한글 입력 상태에서 새 키 지정, 지정 중 ⌘Q와 ⌘W, 지정 중 설정 창 닫기, 앱을 다시 켠 뒤 키 유지, 메뉴 세 항목.
- [ ] **Step 6: 커밋한다.** `git commit -m "feat: add settings window, tray menu and autostart"`

---

### Task 8: 빌드와 전체 확인

**Files:**
- Create: `README.md`
- Modify: `src-tauri/tauri.conf.json`

- [ ] **Step 1: 번들 정보를 채운다.** 앱 이름, 버전 `0.1.0`, 최소 macOS `15.0`, 대상 `app`. CSP는 앱 자신의 파일과 Tauri IPC만 허용한다.
- [ ] **Step 2: 전체 테스트와 빌드를 실행한다.** `npm test`, `cargo test --manifest-path src-tauri/Cargo.toml`, `npm run tauri build` → 모두 성공하고 `Shortkey.app`이 생긴다.
- [ ] **Step 3: 빌드한 앱으로 `/verify`를 실행한다.** 설계 7장의 "직접 실행해 확인" 전부와 아래를 본다.
  - 여는 키를 누른 뒤 0.2초 안에 보이는지 로그 시각으로 10번 잰다.
  - 설정 파일을 망가뜨린 뒤 켜면 기본 키로 시작한다.
  - 자동 실행은 켜고 끈 상태가 시스템 설정에 반영되는지 보고, 끝나면 원래대로 돌려놓는다.
  - 모니터가 하나뿐이면 두 모니터 확인은 하지 못했다고 보고한다.
- [ ] **Step 4: `README.md`를 한국어로 쓴다.** 하는 일, 실행과 빌드 방법, 여는 키 바꾸기, 데이터 파일 위치, 서명하지 않은 앱이라는 점.
- [ ] **Step 5: 커밋한다.** `git commit -m "docs: add README and bundle settings"`
