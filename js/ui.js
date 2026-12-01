export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export function escapeHtml(value = '') { return String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]); }
export function toast(message, type = 'success') {
  const region = $('#toast-region');
  const item = document.createElement('div'); item.className = `toast ${type === 'error' ? 'error' : ''}`; item.textContent = message; region.append(item);
  setTimeout(() => item.remove(), 3200);
}
export function emptyState(icon, title, body, action = '') { return `<div class="empty-state"><span>${icon}</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(body)}</p>${action}</div>`; }
export function activityCard(activity, isFavorite = false, reward = {}) {
  const cooldown=reward.cooldownUntil&&Date.parse(reward.cooldownUntil)>Date.now();
  return `<article class="activity-card"><div class="card-top"><span class="activity-icon">${escapeHtml(activity.icon || '✦')}</span><button class="favorite-button ${isFavorite ? 'is-favorite' : ''}" data-action="favorite" data-id="${escapeHtml(activity.id)}" aria-label="${isFavorite ? 'إزالة من' : 'أضف إلى'} المفضلة">${isFavorite ? '♥' : '♡'}</button></div><h3>${escapeHtml(activity.title)}</h3><p>${escapeHtml(activity.description)}</p><div class="meta-row"><span>◷ ${escapeHtml(activity.duration)} د</span><span>◉ ${activity.cost ? `${escapeHtml(activity.cost)} ر.س` : 'مجاني'}</span><span>${escapeHtml(activity.difficulty || 'سهل')}</span></div>${cooldown?`<p class="cooldown-note" data-cooldown-until="${escapeHtml(reward.cooldownUntil)}">⏳ ${escapeHtml(reward.cooldownLabel||'محجوز XP')} · تقدر تلعبه للمتعة دون نقاط</p>`:''}<div class="card-footer"><span class="category-tag">${escapeHtml(activity.categoryName)}</span><button class="card-open" data-action="open" data-id="${escapeHtml(activity.id)}">التفاصيل ←</button></div></article>`;
}
