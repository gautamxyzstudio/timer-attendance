import { useState } from "react";
import { login } from "./auth";
import logo from "./assets/xyzLogo.webp";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(false);

  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (loading) return;

    if (!email.trim() || !password.trim()) {
      setToast("Please enter both Employee ID and password");
      setTimeout(() => setToast(""), 4000);
      return;
    }

    setError(""); // clear previous error
    setLoading(true);

    try {
      const user = await login(email, password);
      onLogin(user);
    } catch (err) {
      const message =
        err?.response?.data?.error?.message ??
        "Invalid Employee ID or password";

      setError(message); // optional (can remove later)
      setToast(message); // ✅ show toast

      setTimeout(() => {
        setToast("");
      }, 4000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-screen h-screen bg-gray-300 flex items-center justify-center">
      {toast && (
        <div className="fixed top-6 right-6 z-50">
          <div className="relative flex gap-3 bg-white rounded-xl shadow-[0_8px_30px_rgba(0,0,0,0.12)] border border-red-200 px-4 py-3 min-w-[320px] tt-toast-in">
            {/* Accent bar */}
            <div className="absolute left-0 top-0 h-full w-1.5 bg-red-500 rounded-l-xl" />

            {/* Icon */}
            <div className="mt-0.5 text-red-500 text-lg">⚠️</div>

            {/* Content */}
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-900 leading-tight">
                Login failed
              </p>
              <p className="text-sm text-gray-600 mt-0.5">{toast}</p>
            </div>

            {/* Close */}
            <button
              onClick={() => setToast("")}
              className="text-gray-400 hover:text-gray-700 transition"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <div
       
        className="flex items-center justify-center "
      >
        <div
          className="bg-white rounded-md shadow-[0_4px_12px_rgba(0,0,0,0.12)] box-border tt-card-in"
          style={{ width: "372px", height: "352px", padding: "24px 28px" }}
        >
          {/* Logo */}
          <div className="flex justify-center mb-3">
            <img src={logo} alt="X Studio" className="h-6" />
          </div>

          {/* Title */}
          <h1 className="text-2xl font-medium text-center text-[#797571]">
            Welcome
          </h1>
          <p className="text-xs text-[#797571] text-center mb-5">
            Log in to your account
          </p>

          {/* Employee ID */}
          <div className="mb-5">
            <input
              type="text"
              autoCapitalize="characters"
              autoComplete="username"
              placeholder="Enter your Employee ID"
              className="w-full h-10 px-4 border border-[#D6D4D2] rounded-xl bg-[#F7F7F6] text-sm outline-none transition focus:border-[#E47A0E] focus:ring-2 focus:ring-[#E47A0E]/20 disabled:opacity-60"
              value={email}
              disabled={loading}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin(e)}
            />
          </div>

          {/* Password */}
          <div className="mb-4">
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                className="w-full h-10 px-4 pr-10 border border-[#D6D4D2] rounded-xl bg-[#F7F7F6] text-sm outline-none transition focus:border-[#E47A0E] focus:ring-2 focus:ring-[#E47A0E]/20 disabled:opacity-60"
                value={password}
                disabled={loading}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin(e)}
              />

              {/* Eye icon */}
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#797571] hover:text-black cursor-pointer"
              >
                {showPassword ? (
                  /* Eye Off */
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13.875 18.825A10.05 10.05 0 0112 19c-5.523 0-10-4.477-10-10 0-1.014.151-1.99.432-2.91M6.225 6.225A9.956 9.956 0 0112 5c5.523 0 10 4.477 10 10 0 1.61-.381 3.13-1.056 4.475M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <line
                      x1="3"
                      y1="3"
                      x2="21"
                      y2="21"
                      stroke="currentColor"
                      strokeWidth={2}
                    />
                  </svg>
                ) : (
                  /* Eye */
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Remember me */}
          <div className="flex items-center mb-4">
            <input
              type="checkbox"
              id="rememberMe"
              checked={rememberMe}
              disabled={loading}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="mr-2"
            />
            <label htmlFor="rememberMe" className="text-sm text-[#797571]">
              Keep me logged in
            </label>
          </div>

          {/* Login Button */}
          <div className="flex justify-center">
            <button
              onClick={handleLogin}
              disabled={loading}
              className="w-80 h-10 bg-[#E47A0E] text-white text-sm font-medium rounded-xl hover:bg-[#d96f0c] hover:shadow-lg active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? (
                <>
                  <svg
                    className="animate-spin h-4 w-4 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                    ></path>
                  </svg>
                  <span>Logging in...</span>
                </>
              ) : (
                "Login"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
