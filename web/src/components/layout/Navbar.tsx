"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import AccessPill from "@/features/session/components/AccessPill";
import UserMenu from "@/features/session/components/UserMenu";
import Logo from "../ui/Logo";

const BACKDROP_FADE_DISTANCE = 48;

const Navbar = () => {
  const { scrollY } = useScroll();
  const backdropOpacity = useTransform(scrollY, [0, BACKDROP_FADE_DISTANCE], [0, 1]);

  return (
    <nav className="h-navbar px-gutter fixed top-0 left-0 z-20 flex w-screen items-center justify-between gap-4">
      <motion.div
        style={{ opacity: backdropOpacity }}
        className="border-border bg-background/80 pointer-events-none absolute inset-0 -z-10 border-b backdrop-blur-md"
      />
      <Logo />
      <div className="flex items-center gap-3">
        <AccessPill />
        <UserMenu />
      </div>
    </nav>
  );
};

export default Navbar;
