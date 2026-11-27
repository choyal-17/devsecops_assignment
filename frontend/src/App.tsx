import { NavLink, Navigate, Outlet, Route, Routes } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Home,
  LogOut,
  Package,
  PlusCircle,
  Ticket,
} from "lucide-react";
import { isStaff, useAuth } from "./shared/auth";
import ChatWidget from "./chatbot/ChatWidget";
import Auth from "./shared/AuthPage";
import ChatbotPage from "./chatbot/ChatbotPage";
import Dashboard from "./customer/Dashboard";
import Escalations from "./staff/Escalations";
import { OrderDetail, Orders } from "./customer/Orders";
import PolicyPage from "./customer/PolicyPage";
import StaffDashboard from "./staff/StaffDashboard";
import StaffTicket from "./staff/StaffTicket";
import TicketPage from "./customer/TicketPage";
import { NewTicket, TicketsList } from "./customer/Tickets";
import { Spinner } from "./shared/ui";

function Shell({ staff }: { staff: boolean }) {
  const { user, logout } = useAuth();
  const initials = (user?.name || "U")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const links = staff
    ? [
        { to: "/staff", label: "Dashboard", icon: Home, end: true },
        {
          to: "/staff/escalations",
          label: "Escalations",
          icon: AlertTriangle,
          end: false,
        },
      ]
    : [
        { to: "/", label: "Dashboard", icon: Home, end: true },
        { to: "/chat", label: "Support Chat", icon: Bot, end: false },
        { to: "/orders", label: "Orders", icon: Package, end: false },
        { to: "/tickets", label: "Tickets", icon: Ticket, end: true },
        { to: "/tickets/new", label: "New Ticket", icon: PlusCircle, end: true },
        { to: "/policy", label: "Return Policy", icon: BookOpen, end: true },
      ];

  return (
    <div className="min-h-screen bg-[#f8fafc] pb-16 md:flex md:flex-col md:pb-0">
      {/* Top Header Bar matching Figma design */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white px-4 sm:px-6">
        <NavLink
          to={staff ? "/staff" : "/"}
          className="flex items-center gap-3"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-base font-bold text-white shadow-xs">
            S
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold text-slate-900">SupportMate</p>
            <p className="text-[11px] text-slate-500">
              {staff ? "Staff Operations Portal" : "Customer Support Dashboard"}
            </p>
          </div>
        </NavLink>

        <div className="flex items-center gap-4">
          <div className="relative hidden text-slate-500 sm:block">
            <Bell className="h-5 w-5" />
            <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-orange-500" />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700">
              {initials}
            </span>
            <div className="hidden leading-tight sm:block">
              <p className="text-xs font-semibold text-slate-900">
                {user!.name}
              </p>
              <p className="text-[11px] capitalize text-slate-500">
                {user!.role}
              </p>
            </div>
          </div>

          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Left Sidebar matching Figma design */}
        <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white p-4 md:flex">
          <nav className="space-y-1">
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-teal-600 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Bottom Sidebar Status Card matching screenshot */}
          <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-800">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Support Network</span>
            </div>
            <p className="mt-1 text-[11px] text-teal-700">
              All systems active
            </p>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-teal-200/70">
              <div className="h-full w-4/5 rounded-full bg-teal-600" />
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-7">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white px-2 py-1.5 md:hidden">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium transition ${
                isActive ? "text-teal-600" : "text-slate-500"
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      {!staff && <ChatWidget />}
    </div>
  );
}

function Guard({ staff }: { staff: boolean }) {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (isStaff(user) !== staff) {
    return <Navigate to={isStaff(user) ? "/staff" : "/"} replace />;
  }
  return <Shell staff={staff} />;
}

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner />;

  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? (
            <Navigate to={isStaff(user) ? "/staff" : "/"} />
          ) : (
            <Auth mode="login" />
          )
        }
      />
      <Route
        path="/register"
        element={user ? <Navigate to="/" /> : <Auth mode="register" />}
      />

      <Route element={<Guard staff={false} />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/chat" element={<ChatbotPage />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:id" element={<OrderDetail />} />
        <Route path="/tickets" element={<TicketsList />} />
        <Route path="/tickets/new" element={<NewTicket />} />
        <Route path="/tickets/:id" element={<TicketPage />} />
        <Route path="/policy" element={<PolicyPage />} />
      </Route>

      <Route element={<Guard staff />}>
        <Route path="/staff" element={<StaffDashboard />} />
        <Route path="/staff/tickets/:id" element={<StaffTicket />} />
        <Route path="/staff/escalations" element={<Escalations />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
