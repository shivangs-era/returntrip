export const themes = Object.freeze(['castle', 'blue', 'contrast']);
export const seasons = Object.freeze(['off', 'spring', 'autumn']);
export const chooseTheme = value => themes.includes(value) ? value : 'castle';
export const chooseSeason = value => seasons.includes(value) ? value : 'off';

function bindPreference(id, key, attribute, validate) {
  const picker = document.getElementById(id);
  if (!picker) return;
  function apply(value) {
    const selected = validate(value);
    document.documentElement.setAttribute(attribute, selected);
    picker.value = selected;
    return selected;
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  apply(saved);
  picker.addEventListener('change', () => {
    const selected = apply(picker.value);
    try { localStorage.setItem(key, selected); } catch {}
  });
}

bindPreference('theme', 'returntrip-theme', 'data-theme', chooseTheme);
bindPreference('season', 'returntrip-season', 'data-season', chooseSeason);
const seasonControl = document.querySelector?.('.season-picker');
if (seasonControl && typeof matchMedia === 'function') {
  const allowed = matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
  const sync = () => { seasonControl.hidden = !allowed.matches; };
  sync();
  allowed.addEventListener?.('change', sync);
}
