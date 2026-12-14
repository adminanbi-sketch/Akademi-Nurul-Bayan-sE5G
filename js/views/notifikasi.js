// js/views/notifikasi.js - Notifikasi bertarget (per peran / per mahasiswa), status baca per pengguna
window.SiAkad = window.SiAkad || {};

(function(App) {
  function renderNotifikasi() {
    const list = App.db.notif.filter(App.notifVisible).slice(0, 100);
    return `
      <div class="card"><button class="btn g" onclick="markAllNotificationsRead()">Tandai semua dibaca</button></div>
      ${list.length ? list.map((n) => `
        <div class="nt" style="${App.notifUnread(n) ? "" : "opacity:0.6"}">
          ${App.escapeHtml(n.t)}<br>
          <small style="color:var(--mu)">${n.d}${n.w ? " " + n.w : ""}</small>
        </div>`).join("") : `<div class="card" style="text-align:center;color:var(--mu);padding:40px">Tidak ada notifikasi.</div>`}
    `;
  }
  function markAllNotificationsRead() { App.markAllRead(); App.renderApp(); }
  Object.assign(App, { renderNotifikasi, markAllNotificationsRead });
})(window.SiAkad);
