document.addEventListener('DOMContentLoaded', () => {
  // Constants
  const DEFAULT_SETTINGS = {
    theme: 'system',
    redirectDelay: 100,
    showIndicator: true,
    autoRefresh: true,
    playbackMode: 'current-tab',
    playbackSpeedMin: 0.25,
    playbackSpeedMax: 3,
    playbackSpeedStep: 0.25,
    shortcuts: { speedDown: '[', speedUp: ']' }
  };

  const PLAYBACK_LABELS = {
    'new-tab': 'New Tab',
    'current-tab': 'Current Tab',
    'in-page-overlay': 'Overlay',
    'floating-player': 'Floating'
  };

  // DOM Elements
  const mainMenu = document.getElementById('mainMenu');
  const settingsMenu = document.getElementById('settingsMenu');
  const openSettingsBtn = document.getElementById('openSettingsBtn');
  const toggleSwitch = document.getElementById('toggleSwitch');
  const statusIndicator = document.getElementById('statusIndicator');
  const statusDescription = document.getElementById('statusDescription');
  const githubAttribution = document.getElementById('githubAttribution');

  // Application State
  let isEnabled = false;
  let isLoading = true;
  let settingsInitialized = false;
  let extensionVersion = '0.0.0';
  let currentSettings = structuredClone(DEFAULT_SETTINGS);

  // Initialize
  initialize();

  async function initialize() {
    try {
      showLoading();
      extensionVersion = getExtensionVersion();

      const response = await sendMessage({ action: 'getStatus' });
      isEnabled = Boolean(response?.enabled);
      currentSettings = mergeSettings(response?.settings);

      applyTheme(currentSettings.theme);
      updateMainUI();
      isLoading = false;
    } catch (error) {
      console.error('Failed to initialize:', error);
      showError('Failed to connect to extension');
    }
  }

  function mergeSettings(raw = {}) {
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      shortcuts: {
        ...DEFAULT_SETTINGS.shortcuts,
        ...(raw?.shortcuts || {})
      }
    };
  }

  function applyTheme(theme) {
    document.body.classList.remove('theme-dark', 'theme-light', 'theme-system');
    const validTheme = ['dark', 'light', 'system'].includes(theme) ? theme : 'system';
    document.body.classList.add(`theme-${validTheme}`);
  }

  function showLoading() {
    statusIndicator.innerHTML = `
      <div class="youtube-loading">
        <div class="youtube-loading-dot"></div>
        <div class="youtube-loading-dot"></div>
        <div class="youtube-loading-dot"></div>
      </div>
    `;
  }

  function updateMainUI() {
    toggleSwitch.checked = isEnabled;
    toggleSwitch.disabled = false;

    statusIndicator.classList.toggle('status-active', isEnabled);
    statusIndicator.classList.toggle('status-inactive', !isEnabled);
    statusIndicator.innerHTML = `
      <span class="status-dot"></span>
      <span class="status-text">${isEnabled ? 'ACTIVE' : 'INACTIVE'}</span>
    `;

    statusDescription.style.color = '';
    statusDescription.textContent = isEnabled
        ? 'Enjoy your Youtube video without ads'
        : 'Support your youtuber by watching ads';
  }

  // ─── Settings Lifecycle (Load Once + Event Delegation) ────────

  async function ensureSettingsLoaded() {
    if (settingsInitialized) return;

    const response = await fetch('settings.html');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    settingsMenu.innerHTML = await response.text();
    renderAboutSection();
    bindSettingsEvents();
    settingsInitialized = true;
  }

  function renderAboutSection() {
    const infoContent = document.getElementById('infoContent');
    if (!infoContent) return;

    infoContent.innerHTML = `
      <p><strong>Version:</strong> <span id="aboutVersion"></span></p>
      <p><strong>Author:</strong> <a href="https://github.com/justinFransolet/Zapper" target="_blank" rel="noopener noreferrer">Justin Fransolet</a>
        <span class="flag-tooltip">
          <svg class="svg-flag" id="belFlag" viewBox="0 0 100 60" role="button" tabindex="0" aria-label="Learn about Belgium">
            <rect x="0" y="0" width="34" height="60" fill="#000000"/>
            <rect x="33.33" y="0" width="34" height="60" fill="#FDDA24"/>
            <rect x="66.67" y="0" width="33.33" height="60" fill="#EF3340"/>
          </svg>
        </span>
      </p>
    `;

    const versionSpan = document.getElementById('aboutVersion');
    if (versionSpan) versionSpan.textContent = extensionVersion;
  }

  function syncSettingsForm(settings) {
    updateThemeUI(settings.theme);
    updatePlaybackModeUI(settings.playbackMode);

    const fields = {
      redirectDelay: settings.redirectDelay,
      playbackSpeedMin: settings.playbackSpeedMin,
      playbackSpeedMax: settings.playbackSpeedMax,
      playbackSpeedStep: settings.playbackSpeedStep
    };

    Object.entries(fields).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    });

    const showIndicatorEl = document.getElementById('showIndicator');
    const autoRefreshEl = document.getElementById('autoRefresh');
    if (showIndicatorEl) showIndicatorEl.checked = settings.showIndicator !== false;
    if (autoRefreshEl) autoRefreshEl.checked = settings.autoRefresh !== false;

    syncShortcutsUI(settings.shortcuts);
  }

  function syncShortcutsUI(shortcuts) {
    const speedDown = shortcuts?.speedDown || '[';
    const speedUp = shortcuts?.speedUp || ']';

    const speedDownInput = document.getElementById('shortcutSpeedDown');
    const speedUpInput = document.getElementById('shortcutSpeedUp');
    const speedDownKey = document.getElementById('speedDownKey');
    const speedUpKey = document.getElementById('speedUpKey');

    if (speedDownInput) {
      speedDownInput.value = speedDown;
      speedDownInput.dataset.originalValue = speedDown;
    }
    if (speedUpInput) {
      speedUpInput.value = speedUp;
      speedUpInput.dataset.originalValue = speedUp;
    }
    if (speedDownKey) speedDownKey.textContent = speedDown;
    if (speedUpKey) speedUpKey.textContent = speedUp;
  }

  function bindSettingsEvents() {
    // Click delegation inside settingsMenu
    settingsMenu.addEventListener('click', async (e) => {
      const backBtn = e.target.closest('#settingsBackBtn');
      if (backBtn) {
        e.preventDefault();
        showMainMenu();
        return;
      }

      const belFlag = e.target.closest('#belFlag');
      if (belFlag) {
        e.preventDefault();
        chrome.tabs.create({ url: 'https://en.wikipedia.org/wiki/Belgium', active: true });
        showSnackbar('Opening Belgium Wikipedia page...', 'info');
        return;
      }

      const themeCard = e.target.closest('.theme-card');
      if (themeCard) {
        await handleThemeSelect(themeCard.dataset.theme);
        return;
      }

      const playbackCard = e.target.closest('.playback-card');
      if (playbackCard) {
        await handlePlaybackSelect(playbackCard.dataset.playback);
        return;
      }

      const stepperBtn = e.target.closest('.stepper-btn');
      if (stepperBtn) {
        handleStepperClick(stepperBtn);
        return;
      }

      if (e.target.closest('#exportSettingsBtn')) {
        await handleExportSettings();
        return;
      }

      if (e.target.closest('#importSettingsBtn')) {
        document.getElementById('importFileInput')?.click();
        return;
      }

      if (e.target.closest('#resetSettingsBtn')) {
        await handleResetSettings();
        return;
      }

      if (e.target.closest('#resetAllBtn')) {
        await handleResetAll();
      }
    });

    // Keyboard accessibility (Enter / Space) for custom radio cards & flag
    settingsMenu.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;

      const themeCard = e.target.closest('.theme-card');
      if (themeCard) {
        e.preventDefault();
        await handleThemeSelect(themeCard.dataset.theme);
        return;
      }

      const playbackCard = e.target.closest('.playback-card');
      if (playbackCard) {
        e.preventDefault();
        await handlePlaybackSelect(playbackCard.dataset.playback);
        return;
      }

      const belFlag = e.target.closest('#belFlag');
      if (belFlag) {
        e.preventDefault();
        belFlag.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    });

    // Change delegation for inputs, toggles, and file import
    settingsMenu.addEventListener('change', async (e) => {
      const target = e.target;

      if (target.id === 'redirectDelay') {
        const raw = parseInt(target.value, 10);
        const clamped = Number.isNaN(raw) ? 100 : Math.max(0, Math.min(5000, raw));
        target.value = clamped;
        await saveSetting('redirectDelay', clamped);
        showSnackbar('Redirect delay updated');
        return;
      }

      if (target.id === 'showIndicator') {
        await saveSetting('showIndicator', target.checked);
        showSnackbar(target.checked ? 'Redirect indicator enabled' : 'Redirect indicator disabled');
        return;
      }

      if (target.id === 'autoRefresh') {
        await saveSetting('autoRefresh', target.checked);
        showSnackbar(target.checked ? 'Auto-refresh enabled' : 'Auto-refresh disabled');
        return;
      }

      if (['playbackSpeedMin', 'playbackSpeedMax', 'playbackSpeedStep'].includes(target.id)) {
        await handleSpeedChange(target);
        return;
      }

      if (target.id === 'importFileInput') {
        await handleImportSettings(target);
      }
    });

    // Shortcut recording (focusin delegation)
    settingsMenu.addEventListener('focusin', (e) => {
      const input = e.target.closest('.shortcut-input');
      if (!input || input.classList.contains('recording')) return;
      startShortcutRecording(input);
    });
  }

  // ─── Settings Handlers ────────────────────────────────────────

  async function handleThemeSelect(theme) {
    if (!theme) return;
    await saveSetting('theme', theme);
    updateThemeUI(theme);
    applyTheme(theme);
    showSnackbar(`Theme changed to ${theme}`);
  }

  async function handlePlaybackSelect(mode) {
    if (!mode) return;
    await saveSetting('playbackMode', mode);
    updatePlaybackModeUI(mode);
    showSnackbar(`Playback mode changed to ${PLAYBACK_LABELS[mode] || 'Current Tab'}`);
  }

  function handleStepperClick(btn) {
    const stepper = btn.closest('.stepper');
    const input = stepper?.querySelector('input[type="number"]');
    if (!input) return;

    const step = parseFloat(input.step) || 1;
    const min = input.min !== '' ? parseFloat(input.min) : -Infinity;
    const max = input.max !== '' ? parseFloat(input.max) : Infinity;
    const current = parseFloat(input.value) || 0;
    const delta = btn.classList.contains('stepper-plus') ? step : -step;

    input.value = Math.min(max, Math.max(min, +(current + delta).toFixed(4)));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function handleSpeedChange(input) {
    const minAttr = parseFloat(input.min);
    const maxAttr = parseFloat(input.max);
    const fallback = DEFAULT_SETTINGS[input.id];
    const parsed = parseFloat(input.value);

    let val = Number.isNaN(parsed) ? fallback : Math.min(maxAttr, Math.max(minAttr, parsed));

    // Enforce playbackSpeedMin <= playbackSpeedMax invariant
    if (input.id === 'playbackSpeedMin' && val > currentSettings.playbackSpeedMax) {
      val = currentSettings.playbackSpeedMax;
    } else if (input.id === 'playbackSpeedMax' && val < currentSettings.playbackSpeedMin) {
      val = currentSettings.playbackSpeedMin;
    }

    val = +val.toFixed(4);
    input.value = val;

    await saveSetting(input.id, val);
    const label = input.id.replace('playbackSpeed', '');
    showSnackbar(`${label} speed updated`);
  }

  function startShortcutRecording(input) {
    const shortcutKey = input.dataset.shortcutKey;
    input.dataset.originalValue = currentSettings.shortcuts[shortcutKey] || input.value;
    input.classList.add('recording');
    input.value = '...';
    input.select();

    const cleanup = () => {
      document.removeEventListener('keydown', onKeyDown, true);
      input.removeEventListener('blur', onBlur);
      input.classList.remove('recording');
    };

    const onKeyDown = async (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        return;
      }

      if (e.key === 'Escape') {
        input.value = input.dataset.originalValue || '';
        cleanup();
        input.blur();
        return;
      }

      const key = e.key;
      const updatedShortcuts = {
        ...currentSettings.shortcuts,
        [shortcutKey]: key
      };

      cleanup();
      await saveSetting('shortcuts', updatedShortcuts);
      syncShortcutsUI(currentSettings.shortcuts);
      showSnackbar(`Shortcut "${key}" saved`);
      input.blur();
    };

    const onBlur = () => {
      if (input.classList.contains('recording')) {
        input.value = input.dataset.originalValue || '';
      }
      cleanup();
    };

    document.addEventListener('keydown', onKeyDown, true);
    input.addEventListener('blur', onBlur, { once: true });
  }

  async function handleExportSettings() {
    try {
      const response = await sendMessage({ action: 'exportSettings' });
      if (!response?.success || !response.settings) {
        throw new Error(response?.error || 'No settings returned');
      }

      const excludedKeys = new Set([
        'updateAvailable',
        'latestVersion',
        'downloadUrl',
        'releaseNotes'
      ]);

      const clean = {};
      Object.keys(response.settings).forEach((key) => {
        if (!key.startsWith('chrome') && !excludedKeys.has(key)) {
          clean[key] = response.settings[key];
        }
      });

      clean._exportedAt = new Date().toISOString();
      clean._version = extensionVersion;

      const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const date = new Date().toISOString().split('T')[0];
      a.href = url;
      a.download = `zapper-settings-${date}.json`;
      a.click();
      URL.revokeObjectURL(url);

      showSnackbar('Settings exported successfully', 'success');
    } catch (err) {
      showSnackbar(`Export failed: ${err.message}`, 'error');
    }
  }

  async function handleImportSettings(fileInput) {
    const file = fileInput.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid JSON: expected an object');
      }

      const response = await sendMessage({ action: 'importSettings', settings: data });
      if (!response?.success) {
        throw new Error(response?.error || 'Import failed');
      }

      const statusRes = await sendMessage({ action: 'getStatus' });
      currentSettings = mergeSettings(statusRes?.settings);
      applyTheme(currentSettings.theme);
      syncSettingsForm(currentSettings);
      showSnackbar('Settings imported successfully', 'success');
    } catch (err) {
      showSnackbar(`Import failed: ${err.message}`, 'error');
    } finally {
      fileInput.value = '';
    }
  }

  async function handleResetSettings() {
    const confirmed = await showConfirmModal(
        'Reset Settings',
        'Reset all settings to their default values?'
    );
    if (!confirmed) return;

    const defaults = structuredClone(DEFAULT_SETTINGS);
    await sendMessage({
      action: 'updateSettings',
      settings: defaults
    });

    const response = await sendMessage({ action: 'getStatus' });
    currentSettings = mergeSettings(response?.settings || defaults);

    applyTheme(currentSettings.theme);
    syncSettingsForm(currentSettings);
    showSnackbar('Settings reset to defaults');
  }

  async function handleResetAll() {
    const confirmed = await showConfirmModal(
        'Reset All Data',
        'This will reset all data including your preferences. Are you sure?'
    );
    if (!confirmed) return;

    await sendMessage({ action: 'resetAll' });
    currentSettings = structuredClone(DEFAULT_SETTINGS);
    isEnabled = false;

    applyTheme(currentSettings.theme);
    syncSettingsForm(currentSettings);
    updateMainUI();
    showSnackbar('All data has been reset');
    showMainMenu();
  }

  // ─── UI State Updaters ────────────────────────────────────────

  function updateThemeUI(theme) {
    document.querySelectorAll('.theme-card').forEach((card) => {
      const isActive = card.dataset.theme === theme;
      card.classList.toggle('active', isActive);
      card.setAttribute('aria-checked', String(isActive));
    });
  }

  function updatePlaybackModeUI(mode) {
    document.querySelectorAll('.playback-card').forEach((card) => {
      const isActive = card.dataset.playback === mode;
      card.classList.toggle('active', isActive);
      card.setAttribute('aria-checked', String(isActive));
    });
  }

  async function saveSetting(key, value) {
    currentSettings[key] = value;
    await sendMessage({
      action: 'updateSettings',
      settings: { [key]: value }
    });
  }

  function showMainMenu() {
    settingsMenu.classList.add('hidden');
    mainMenu.classList.remove('hidden');
    toggleSwitch.disabled = false;
  }

  async function openSettingsMenu() {
    try {
      await ensureSettingsLoaded();
      const response = await sendMessage({ action: 'getStatus' });
      currentSettings = mergeSettings(response?.settings);
      syncSettingsForm(currentSettings);

      mainMenu.classList.add('hidden');
      settingsMenu.classList.remove('hidden');
    } catch (error) {
      console.error('Failed to load settings page:', error);
      showSnackbar('Failed to load settings. Please try again.', 'error');
    }
  }

  // ─── Confirmation Modal ───────────────────────────────────────

  function showConfirmModal(title, message) {
    return new Promise((resolve) => {
      const modal = document.getElementById('confirmModal');
      const titleEl = document.getElementById('confirmModalTitle');
      const messageEl = document.getElementById('confirmModalMessage');
      const acceptBtn = document.getElementById('confirmModalAccept');
      const cancelBtn = document.getElementById('confirmModalCancel');
      const closeBtn = document.getElementById('confirmModalClose');

      if (!modal || !titleEl || !messageEl || !acceptBtn || !cancelBtn || !closeBtn) {
        resolve(false);
        return;
      }

      titleEl.textContent = title;
      messageEl.textContent = message;
      modal.classList.remove('hidden');

      const cleanup = (result) => {
        modal.classList.add('hidden');
        acceptBtn.removeEventListener('click', onAccept);
        cancelBtn.removeEventListener('click', onCancel);
        closeBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onEscape);
        resolve(result);
      };

      const onAccept = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBackdrop = (e) => {
        if (e.target === modal) cleanup(false);
      };
      const onEscape = (e) => {
        if (e.key === 'Escape') cleanup(false);
      };

      acceptBtn.addEventListener('click', onAccept);
      cancelBtn.addEventListener('click', onCancel);
      closeBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onEscape);
      cancelBtn.focus();
    });
  }

  // ─── Main Menu Event Listeners ────────────────────────────────

  openSettingsBtn.addEventListener('click', openSettingsMenu);

  toggleSwitch.addEventListener('change', async function () {
    if (isLoading) return;

    const newState = this.checked;
    toggleSwitch.disabled = true;

    try {
      const response = await sendMessage({
        action: 'toggle',
        enabled: newState
      });

      if (response?.success) {
        isEnabled = newState;
        updateMainUI();
        showSnackbar(
            newState ? 'No cookie mode enabled' : 'No cookie mode disabled',
            newState ? 'success' : 'info'
        );
      } else {
        throw new Error('Toggle failed');
      }
    } catch (error) {
      console.error('Toggle error:', error);
      toggleSwitch.checked = !newState;
      showSnackbar('Failed to update settings', 'error');
    } finally {
      toggleSwitch.disabled = false;
    }
  });

  function openGitHubRepo() {
    chrome.tabs.create({
      url: 'https://github.com/justinFransolet/Zapper',
      active: true
    });
    showSnackbar('Opening GitHub repository...', 'info');
    setTimeout(() => window.close(), 300);
  }

  githubAttribution.addEventListener('click', openGitHubRepo);
  githubAttribution.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openGitHubRepo();
    }
  });

  // ─── Helpers ──────────────────────────────────────────────────

  function sendMessage(message) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve(response);
        }
      });
    });
  }

  function getExtensionVersion() {
    try {
      return chrome.runtime.getManifest().version;
    } catch (error) {
      console.error('Failed to get extension version:', error);
      return '0.0.0';
    }
  }

  function showSnackbar(message, type = 'info') {
    const existingSnackbar = document.querySelector('.youtube-snackbar');
    if (existingSnackbar) {
      existingSnackbar.remove();
    }

    const iconMap = {
      success: 'check-circle',
      error: 'exclamation-circle',
      warning: 'exclamation-triangle',
      info: 'info-circle'
    };

    const snackbar = document.createElement('div');
    snackbar.className = `youtube-snackbar ${type}`;

    const icon = document.createElement('i');
    icon.className = `fas fa-${iconMap[type] || iconMap.info}`;

    const text = document.createElement('span');
    text.textContent = message;

    snackbar.append(icon, text);
    document.body.appendChild(snackbar);

    requestAnimationFrame(() => {
      snackbar.classList.add('show');
    });

    setTimeout(() => {
      snackbar.classList.remove('show');
      setTimeout(() => snackbar.remove(), 300);
    }, 3000);
  }

  function showError(message) {
    statusIndicator.classList.remove('status-active');
    statusIndicator.classList.add('status-inactive');
    statusIndicator.innerHTML = `
      <span class="status-dot"></span>
      <span class="status-text">ERROR</span>
    `;
    statusDescription.textContent = message;
    statusDescription.style.color = 'var(--error-color)';
    toggleSwitch.disabled = true;
  }
});