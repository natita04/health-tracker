import { createContext, useContext } from 'react'

/** Opens the menu (settings) from any screen's header. */
export const MenuContext = createContext<() => void>(() => {})
export const useOpenMenu = () => useContext(MenuContext)
