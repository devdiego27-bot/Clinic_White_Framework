import {
  NavLink,
} from "react-router-dom";

import {
  CalendarIcon,
  HomeIcon,
  UserIcon,
} from "./Icons";

export default function BottomNav() {
  return (
    <nav
      className="bottom-nav"
      aria-label="Navegação principal"
    >
      <NavLink
        to="/"
        end
      >
        <HomeIcon />
        <span>Meu dia</span>
      </NavLink>

      <NavLink
        to="/agenda"
      >
        <CalendarIcon />
        <span>Agenda</span>
      </NavLink>

      <NavLink
        to="/perfil"
      >
        <UserIcon />
        <span>Perfil</span>
      </NavLink>
    </nav>
  );
}
