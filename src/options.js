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
  const customInputs = Array.from(
    document.querySelectorAll('input[data-custom-type]')
  );
  const pausedInput = document.getElementById('paused');
  const defaultEnabledInput = document.getElementById('default-enabled');
  const expandDescriptionsInput = document.getElementById(
    'expand-descriptions'
  );
  const debugInput = document.getElementById('debug');
  const resetButton = document.getElementById('reset');
  const status = document.getElementById('status');

  const IDLE_STATUS = 'Settings are saved automatically.';
  let statusTimer = 0;

  function render(rules) {
    for (const input of hideInputs) {
      input.checked = rules.hide.includes(input.value);
    }
    for (const input of customInputs) {
      const labels = rules.customLabels
        ? rules.customLabels[input.dataset.customType] || []
        : [];
      input.value = labels.join(', ');
    }
    pausedInput.checked = rules.paused;
    defaultEnabledInput.checked = rules.defaultEnabled;
    expandDescriptionsInput.checked = rules.expandDescriptions;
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

  function parseCustomLabels(value) {
    return value
      .split(',')
      .map((label) => label.trim())
      .filter(Boolean);
  }

  function selectedCustomLabels() {
    const customLabels = {};
    for (const input of customInputs) {
      customLabels[input.dataset.customType] = parseCustomLabels(input.value);
    }
    return customLabels;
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
    } else if (target.dataset.customType) {
      update({ customLabels: selectedCustomLabels() });
    } else if (target === pausedInput) {
      update({ paused: pausedInput.checked });
    } else if (target === defaultEnabledInput) {
      update({ defaultEnabled: defaultEnabledInput.checked });
    } else if (target === expandDescriptionsInput) {
      update({ expandDescriptions: expandDescriptionsInput.checked });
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
      expandDescriptions: settings.DEFAULTS.expandDescriptions,
      customLabels: {
        remote: [...settings.DEFAULTS.customLabels.remote],
        hybrid: [...settings.DEFAULTS.customLabels.hybrid],
        onsite: [...settings.DEFAULTS.customLabels.onsite],
      },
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
