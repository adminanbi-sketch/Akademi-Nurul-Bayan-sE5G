// js/auth.js - Adapter autentikasi Supabase; mode demo dipertahankan secara eksplisit untuk pengembangan.
window.SiAkad = window.SiAkad || {};
(function (App) {
  const client = () => App.supabaseClient;
  const authEnabled = () => !!(App.supabaseReady && !App.demoMode);
  async function signIn(email, password) {
    if (!authEnabled()) throw new Error("Autentikasi server belum diaktifkan. Periksa konfigurasi Supabase dan mode demo.");
    const { data, error } = await client().auth.signInWithPassword({ email, password });
    if (error) throw error;
    const { data: profile, error: profileError } = await client().from("user_profiles")
      .select("role, display_name, student_id, lecturer_id, active")
      .eq("id", data.user.id).single();
    if (profileError || !profile) {
      await client().auth.signOut();
      throw new Error("Profil pengguna belum dibuat oleh Admin. Hubungi pengelola ANBI.");
    }
    if (profile.active === false) {
      await client().auth.signOut();
      throw new Error("Akun dinonaktifkan. Hubungi Admin Akademik.");
    }
    if (!["admin", "dosen", "mahasiswa"].includes(profile.role)) {
      await client().auth.signOut();
      throw new Error("Peran akun tidak valid.");
    }
    applyProfile(data.user, profile);
    return profile;
  }
  function applyProfile(user, profile) {
    App.S.authUserId = user.id;
    App.S.authEmail = user.email || "";
    App.S.role = profile.role;
    App.S.me = profile.role === "admin" ? "admin" : profile.role === "dosen" ? profile.lecturer_id : profile.student_id;
    App.S.displayName = profile.display_name || user.email || "Pengguna";
    App.S.logged = true;
    App.S.v = "dash";
  }
  async function restoreSession() {
    if (!authEnabled()) return false;
    const { data, error } = await client().auth.getSession();
    if (error || !data.session) return false;
    const user = data.session.user;
    const { data: profile, error: pe } = await client().from("user_profiles")
      .select("role, display_name, student_id, lecturer_id, active").eq("id", user.id).single();
    if (pe || !profile || profile.active === false) {
      await client().auth.signOut();
      return false;
    }
    applyProfile(user, profile);
    return true;
  }
  async function signOut() {
    if (authEnabled()) {
      const { error } = await client().auth.signOut();
      if (error) console.warn("Supabase sign out:", error.message);
    }
    App.S.authUserId = null; App.S.authEmail = null; App.S.displayName = null;
  }
  async function requestPasswordReset(email) {
    if (!authEnabled()) throw new Error("Reset kata sandi hanya tersedia setelah autentikasi Supabase diaktifkan.");
    const { error } = await client().auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname + "?reset-password=1"
    });
    if (error) throw error;
  }
  async function updatePassword(password) {
    if (!authEnabled()) throw new Error("Autentikasi server belum aktif.");
    const { error } = await client().auth.updateUser({ password });
    if (error) throw error;
  }
  Object.assign(App, { authEnabled, signIn, restoreSession, signOut, requestPasswordReset, updatePassword });
})(window.SiAkad);
