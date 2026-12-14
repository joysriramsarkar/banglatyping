"use client";

import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/db';
import { useRouter } from 'next/navigation';

interface AuthUser {
    id: string;
    email?: string;
    user_metadata?: {
        display_name?: string;
        avatar_url?: string;
        keyboard_layout?: string;
    };
}

interface AuthContextType {
    user: AuthUser | null;
    loading: boolean;
    signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        // A deploy without real NEXT_PUBLIC_SUPABASE_* env vars must still
        // render the public site. Skip auth wiring entirely in that case.
        if (!isSupabaseConfigured()) {
            setLoading(false);
            return;
        }

        let active = true;
        const syncGuestProgress = (userId: string) => {
            // Upload any practice done as a guest before first login.
            // Lazy import + warn-only: sync must never break auth.
            void import('@/lib/guest-storage')
                .then((m) => m.syncGuestSessionsToUser(userId))
                .then((count) => {
                    if (count > 0 && active) {
                        console.info(`Synced ${count} guest session(s) to your account.`);
                    }
                })
                .catch((err) => console.warn('Guest session sync skipped:', err));
        };
        const getSession = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (!active) return;
                setUser(session?.user as AuthUser | null);
                if (session?.user) syncGuestProgress(session.user.id);
            } catch (error) {
                console.error('Failed to restore session:', error);
            } finally {
                if (active) setLoading(false);
            }
        };

        void getSession();

        const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user as AuthUser | null);
            setLoading(false);
            if (session?.user) syncGuestProgress(session.user.id);
        });

        return () => {
            active = false;
            authListener?.subscription.unsubscribe();
        };
    }, []);

    const signOut = async () => {
        if (isSupabaseConfigured()) {
            try {
                await supabase.auth.signOut();
            } catch (error) {
                console.error('Sign out failed:', error);
            }
        }
        setUser(null);
        router.push('/login');
    };

    return (
        <AuthContext.Provider value={{ user, loading, signOut }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
