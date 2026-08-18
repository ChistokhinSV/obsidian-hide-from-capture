import { Plugin, Notice, setIcon, WorkspaceWindow } from "obsidian";

interface HideFromCaptureSettings {
	enabled: boolean;
}

const DEFAULT_SETTINGS: HideFromCaptureSettings = { enabled: true };

export default class HideFromCapturePlugin extends Plugin {
	settings: HideFromCaptureSettings;
	ribbonIconEl: HTMLElement;
	remote: typeof import("@electron/remote") | null = null;
	remoteAvailable = false;
	isWindows = process.platform === "win32";

	async onload() {
		await this.loadSettings();

		if (this.isWindows) {
			try {
				// eslint-disable-next-line @typescript-eslint/no-require-imports -- dynamic
				// import() of an external CJS module isn't guaranteed to expose named
				// exports via Node's cjs-module-lexer interop; require() always returns
				// the raw module.exports object, which BrowserWindow access depends on.
				this.remote = require("@electron/remote") as typeof import("@electron/remote");
				this.remoteAvailable = !!this.remote?.BrowserWindow;
			} catch (e) {
				console.error("hide-from-capture: @electron/remote unavailable", e);
			}
		}

		this.ribbonIconEl = this.addRibbonIcon(
			this.settings.enabled ? "eye-off" : "eye",
			"Toggle hide from screen capture",
			() => this.toggleProtection()
		);
		this.refreshRibbonIcon();

		if (this.remoteAvailable) {
			this.applyProtectionToAllWindows(this.settings.enabled);
		}

		// Newly popped-out panes get a fresh OS window - re-apply current state.
		this.registerEvent(
			this.app.workspace.on("window-open", (_win: WorkspaceWindow, _window: Window) => {
				if (this.remoteAvailable) this.applyProtectionToAllWindows(this.settings.enabled);
			})
		);
	}

	onunload() {
		if (this.remoteAvailable) this.applyProtectionToAllWindows(false);
	}

	applyProtectionToAllWindows(enabled: boolean) {
		if (!this.remoteAvailable) return;
		try {
			for (const w of this.remote!.BrowserWindow.getAllWindows()) {
				w.setContentProtection(enabled);
			}
		} catch (e) {
			console.error("hide-from-capture: setContentProtection failed", e);
			new Notice("Hide From Capture: failed to apply protection.");
		}
	}

	async toggleProtection() {
		if (!this.isWindows) return;
		this.settings.enabled = !this.settings.enabled;
		await this.saveSettings();
		this.applyProtectionToAllWindows(this.settings.enabled);
		this.refreshRibbonIcon();
	}

	refreshRibbonIcon() {
		setIcon(this.ribbonIconEl, this.settings.enabled ? "eye-off" : "eye");
		this.ribbonIconEl.toggleClass("hide-from-capture-active", this.settings.enabled);
	}

	async loadSettings() {
		const loaded = (await this.loadData()) as Partial<HideFromCaptureSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
