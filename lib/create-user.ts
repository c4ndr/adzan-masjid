const API_KEY = 'AIzaSyBrx5fEWWuluy8K44aqzPBuLc8UHpzYs3I';

interface SignUpResult {
  localId: string;
  email: string;
}

// Creates a new Firebase Auth user via the Identity Toolkit REST API instead
// of the client SDK, so it does not replace the currently signed-in admin session.
export async function createAuthUser(email: string, password: string): Promise<SignUpResult> {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: false }),
    }
  );
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || 'Gagal membuat akun');
  return { localId: json.localId, email: json.email };
}
