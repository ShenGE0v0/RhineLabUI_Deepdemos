type EntryOptions = {
  root: HTMLElement;
  start: () => void;
};

/**
 * Replace the entry screen with the reconnect state. Used both when the app
 * chunk never arrives (startup-shell.ts) and when the scene fails (main.ts).
 */
export function showStartupError(root: HTMLElement, error: unknown) {
  const reason =
    error instanceof Error && error.message
      ? error.message
      : String(error ?? "未知错误");
  const title = document.createElement("strong");
  title.textContent = "CONNECTION INTERRUPTED";
  const body = document.createElement("p");
  body.textContent =
    "档案终端未能载入。请检查网络和浏览器硬件加速设置，然后重新连接。";
  const detail = document.createElement("p");
  detail.className = "error-detail";
  detail.textContent = reason;
  const reconnect = document.createElement("button");
  reconnect.type = "button";
  reconnect.textContent = "RECONNECT →";
  reconnect.addEventListener("click", () => location.reload());
  const state = document.createElement("div");
  state.className = "error-state";
  state.append(title, body, detail, reconnect);
  title.id = "startup-error-title";
  body.id = "startup-error-help";
  root.removeAttribute("aria-label");
  root.setAttribute("aria-labelledby", title.id);
  root.setAttribute("aria-describedby", body.id);
  root.classList.remove("loaded");
  root.inert = false;
  root.replaceChildren(state);
  reconnect.focus({ preventScroll: true });
}

/** Owns the entry gesture and keyboard focus. */
export class StartupGate {
  private state: "loading" | "waiting" | "started" = "loading";
  private button: HTMLButtonElement;
  private status: HTMLElement;
  private label: HTMLElement;
  constructor(private options: EntryOptions) {
    const { root } = options;
    this.label = root.querySelector<HTMLElement>(":scope > span")!;
    this.button = root.querySelector<HTMLButtonElement>(".entry-start")!;
    this.status = root.querySelector<HTMLElement>(".entry-status")!;
    root.addEventListener("click", (event) => {
      event.stopPropagation();
      if (this.state === "waiting") this.finish();
    });
    root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key !== "Tab" || !this.button.isConnected) return;
      if (this.button.disabled) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      this.button.focus();
    });
  }
  get phase() {
    return this.state;
  }
  ready() {
    this.state = "waiting";
    this.options.root.dataset.entry = "waiting";
    this.button.disabled = false;
    this.button.textContent = "点击进入 →";
    this.label.textContent = "DEEPDEMOS / READY";
    this.status.textContent = "轻触屏幕或按 Enter 开始";
    this.button.focus({ preventScroll: true });
  }
  private finish() {
    if (this.state === "started") return;
    this.state = "started";
    this.options.start();
  }
}
