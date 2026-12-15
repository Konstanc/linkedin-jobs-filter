/*
 * Options page logic. Every change is written to browser.storage.local
 * immediately; open LinkedIn tabs react through storage.onChanged.
 */
(function () {
  'use strict';

  const { settings } = LJF;

  const hideInputs = Array.from(
    document.querySelectorAll('input[name="hide"]')
  );
  const pausedInput = document.getElementById('paused');
  const defaultEnabledInput = document.getElementById('default-enabled');
  const debugInput = document.getElementById('debug');
  const resetButton = document.getElementById('reset');
  const status = document.getElementById('status');

  const IDLE_STATUS = 'Settings are saved automatically.';
  let statusTimer = 0;

  function render(rules) {
    for (const input of hideInputs) {
      input.checked = rules.hide.includes(input.value);
    }
    pausedInput.checked = rules.paused;
    defaultEnabledInput.checked = rules.defaultEnabled;
    debugInput.checked = rules.debug;
  }

  function flash(message) {
    status.textContent = message;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      status.textContent = IDLE_STATUS;
    }, 1800);
  }

  function selectedHideTypes() {
    return hideInputs
      .filter((input) => input.checked)
      .map((input) => input.value);
  }

  async function update(patch) {
    try {
      const rules = await settings.save(patch);
      render(rules);
      flash('Saved');
    } catch (error) {
      console.error('[ljf] could not save settings', error);
      status.textContent = 'Could not save settings.';
    }
  }

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.name === 'hide') {
      update({ hide: selectedHideTypes() });
    } else if (target === pausedInput) {
      update({ paused: pausedInput.checked });
    } else if (target === defaultEnabledInput) {
      update({ defaultEnabled: defaultEnabledInput.checked });
    } else if (target === debugInput) {
      update({ debug: debugInput.checked });
    }
  });

  resetButton.addEventListener('click', () => {
    update({
      hide: [...settings.DEFAULTS.hide],
      paused: settings.DEFAULTS.paused,
      debug: settings.DEFAULTS.debug,
      defaultEnabled: settings.DEFAULTS.defaultEnabled,
    });
  });

  settings.onChange(render);

  settings
    .load()
    .then(render)
    .catch((error) => {
      console.error('[ljf] could not load settings', error);
      status.textContent = 'Could not load settings.';
    });
})();
