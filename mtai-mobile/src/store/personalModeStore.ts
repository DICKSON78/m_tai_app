import { create } from 'zustand';
import type { User } from '../api/types';

export const PERSONAL_HOME = '/(customer)' as const;

export const ROLE_HOME = {
    customer: '/(customer)',
    transporter: '/(transporter)',
    employee: '/(employee)',
    business_owner: '/(owner)',
    admin: '/(admin)',
} as const satisfies Record<User['role'], string>;

export type RoleHomePath = (typeof ROLE_HOME)[keyof typeof ROLE_HOME];

export function roleHomePath(role?: User['role'] | string | null): RoleHomePath {
    switch (role) {
        case 'customer':
            return ROLE_HOME.customer;
        case 'transporter':
        case 'delivery':
        case 'delivery_agent':
        case 'driver':
        case 'rider':
            return ROLE_HOME.transporter;
        case 'employee':
        case 'staff':
            return ROLE_HOME.employee;
        case 'business_owner':
        case 'owner':
            return ROLE_HOME.business_owner;
        case 'admin':
            return ROLE_HOME.admin;
        default:
            return ROLE_HOME.customer;
    }
}

interface PersonalModeState {
    /** In-memory only: restarting the app always returns to the stored role. */
    isPersonal: boolean;
    enterPersonalMode: () => void;
    exitPersonalMode: () => void;
}

export const usePersonalModeStore = create<PersonalModeState>((set) => ({
    isPersonal: false,
    enterPersonalMode: () => set({ isPersonal: true }),
    exitPersonalMode: () => set({ isPersonal: false }),
}));
