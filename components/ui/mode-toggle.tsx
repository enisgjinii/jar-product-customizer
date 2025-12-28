"use client"

import * as React from "react"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"

import { toast } from "react-hot-toast"

export function ModeToggle() {
    const { theme, setTheme } = useTheme()

    const toggleTheme = () => {
        const newTheme = theme === "light" ? "dark" : "light"
        setTheme(newTheme)
        toast.success(`Theme switched to ${newTheme} mode`, {
            icon: newTheme === "dark" ? "🌙" : "☀️",
            style: {
                borderRadius: '10px',
                background: newTheme === "dark" ? '#333' : '#fff',
                color: newTheme === "dark" ? '#fff' : '#000',
            },
        })
    }

    return (
        <Button variant="outline" size="icon" onClick={toggleTheme} className="rounded-full shadow-md backdrop-blur-sm bg-background/80">
            <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            <span className="sr-only">Toggle theme</span>
        </Button>
    )
}
