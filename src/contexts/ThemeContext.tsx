// contexts/ThemeContext.tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';
import { Colors, ColorScheme, ThemeColors } from '../constants/Colors';

interface ThemeContextType {
    theme: ColorScheme;
    colors: ThemeColors;
    isDark: boolean;
    toggleTheme: () => void;
    setTheme: (theme: ColorScheme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = '@recycle_app_theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
    const systemTheme = useRNColorScheme();
    // undefined while loading, null when following the system.
    const [preference, setPreference] = useState<ColorScheme | null>();
    const theme = preference ?? (systemTheme === 'dark' ? 'dark' : 'light');

    useEffect(() => {
        let active = true;
        AsyncStorage.getItem(THEME_STORAGE_KEY).then(saved => {
            if (active) setPreference(saved === 'light' || saved === 'dark' ? saved : null);
        }).catch(error => {
            console.error('Failed to load theme:', error);
            if (active) setPreference(null);
        });
        return () => { active = false; };
    }, []);

    const setTheme = async (newTheme: ColorScheme) => {
        try {
            await AsyncStorage.setItem(THEME_STORAGE_KEY, newTheme);
            setPreference(newTheme);
        } catch (error) {
            console.error('Failed to save theme:', error);
        }
    };

    const toggleTheme = () => {
        const newTheme = theme === 'light' ? 'dark' : 'light';
        setTheme(newTheme);
    };

    const value: ThemeContextType = {
        theme,
        colors: Colors[theme],
        isDark: theme === 'dark',
        toggleTheme,
        setTheme,
    };

    if (preference === undefined) {
        return null; // Or a loading screen
    }

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}
