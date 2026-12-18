import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  fetchMeApi,
  loginUserApi,
  registerUserApi,
  updateProfileApi,
} from "../api/authApi.js";
import {
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from "../api/client.js";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetchMeApi();
        if (active) setUser(res.data.user);
      } catch {
        if (active) logout();
      } finally {
        if (active) setLoading(false);
      }
    };
    bootstrap();
    return () => {
      active = false;
    };
  }, [token, logout]);

  const login = async (credentials) => {
    const res = await loginUserApi(credentials);
    const { token: newToken, user: loggedUser } = res.data;
    setStoredToken(newToken);
    setToken(newToken);
    setUser(loggedUser);
    return loggedUser;
  };

  const register = async (payload) => {
    await registerUserApi(payload);
    // Automatically sign the new user in right after registration
    return login({ email: payload.email, password: payload.password });
  };

  const updateProfile = async (payload) => {
    const res = await updateProfileApi(payload);
    setUser(res.data.user);
    return res.data.user;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
