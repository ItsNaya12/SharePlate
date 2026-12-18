
import { useState } from "react";
import { supabase } from "./supabaseClient";
import "./Auth.css";

function Auth({
  onBack,
  onLoginSuccess,
  isRecovery = false,
  onRecoveryComplete,
}) {
  const [isLogin, setIsLogin] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [role, setRole] = useState("receiver");
  const [message, setMessage] = useState("");
  const [recoveryDone, setRecoveryDone] = useState(false);

  // Login and Signup
  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("Please wait...");

    if (isLogin) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setMessage(error.message);
      } else {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single();

        if (profileError) {
          setMessage(profileError.message);
        } else {
          onLoginSuccess(profile.role);
        }
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            role: role,
          },
        },
      });

      if (error) {
        setMessage(error.message);
      } else if (data.session) {
        setMessage("Registration successful!");
      } else {
        setMessage("Registration successful! Please verify your email.");
      }
    }
  }

  // Send password reset email
  async function handleResetPassword() {
    if (!email) {
      setMessage("Please enter your registered email first.");
      return;
    }

    setMessage("Sending reset link...");

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Reset link sent! Please check your email.");
    }
  }

  // Save the new password
  async function handleNewPassword(e) {
    e.preventDefault();

    if (newPassword.length < 6) {
      setMessage("Password must contain at least 6 characters.");
      return;
    }

    setMessage("Updating password...");

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Password updated successfully!");
      setRecoveryDone(true);
    }
  }

  // Finish password recovery and return to login
  async function finishRecovery() {
    await supabase.auth.signOut();
    onRecoveryComplete();
  }

  // Password recovery screen
  if (isRecovery) {
    return (
      <div className="auth-container">
        <form
          className="auth-form"
          onSubmit={handleNewPassword}
        >
          <h2>Reset Your Password</h2>

          {!recoveryDone ? (
            <>
              <p>Enter your new SharePlate password.</p>

              <input
                type="password"
                placeholder="New Password (minimum 6 characters)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={6}
                required
              />

              <button type="submit">
                Update Password
              </button>
            </>
          ) : (
            <button type="button" onClick={finishRecovery}>
              Go to Login
            </button>
          )}

          {message && <p className="auth-message">{message}</p>}
        </form>
      </div>
    );
  }

  // Normal login and registration screen
  return (
    <div className="auth-container">
      <form className="auth-form" onSubmit={handleSubmit}>
        <button
          type="button"
          className="back-btn"
          onClick={onBack}
        >
          ← Back to Home
        </button>

        <h2>{isLogin ? "Welcome Back!" : "Create Account"}</h2>

        <p>
          {isLogin
            ? "Login to your SharePlate account"
            : "Join SharePlate and make a difference"}
        </p>

        {!isLogin && (
          <>
            <input
              type="text"
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />

            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="receiver">Food Receiver</option>
              <option value="donor">Food Donor</option>
            </select>

            <p>Selected role: {role}</p>
          </>
        )}

        <input
          type="email"
          placeholder="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password (minimum 6 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={6}
          required
        />

        {isLogin && (
          <p
            onClick={handleResetPassword}
            style={{ cursor: "pointer", color: "blue" }}
          >
            Forgot Password?
          </p>
        )}

        <button type="submit">
          {isLogin ? "Login" : "Register"}
        </button>

        <p className="switch-auth">
          {isLogin ? "New to SharePlate?" : "Already have an account?"}

          <span
            onClick={() => {
              setIsLogin(!isLogin);
              setMessage("");
            }}
          >
            {isLogin ? " Create Account" : " Login"}
          </span>
        </p>

        {message && <p className="auth-message">{message}</p>}
      </form>
    </div>
  );
}

export default Auth;
