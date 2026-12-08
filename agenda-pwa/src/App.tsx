import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import {
  AuthProvider,
} from "./contexts/AuthContext";

import ProtectedRoute
  from "./components/ProtectedRoute";

import InstallExperience
  from "./components/InstallExperience";

import AppLayout
  from "./components/AppLayout";

import Login
  from "./pages/Login";

import PrimeiroAcesso
  from "./pages/PrimeiroAcesso";

import Hoje
  from "./pages/Hoje";

import Agenda
  from "./pages/Agenda";

import Perfil
  from "./pages/Perfil";

function Rotas() {
  return (
    <Routes>
      <Route
        path="/login"
        element={<Login />}
      />

      <Route
        path="/primeiro-acesso"
        element={
          <PrimeiroAcesso />
        }
      />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={<Hoje />}
        />

        <Route
          path="agenda"
          element={<Agenda />}
        />

        <Route
          path="perfil"
          element={<Perfil />}
        />
      </Route>

      <Route
        path="*"
        element={
          <Navigate
            to="/"
            replace
          />
        }
      />
    </Routes>
  );
}

export default function App() {
  const basename =
    import.meta.env.BASE_URL === "/"
      ? "/"
      : import.meta.env.BASE_URL
          .replace(/\/$/, "");

  return (
    <BrowserRouter
      basename={basename}
    >
      <AuthProvider>
        <InstallExperience />
        <Rotas />
      </AuthProvider>
    </BrowserRouter>
  );
}
