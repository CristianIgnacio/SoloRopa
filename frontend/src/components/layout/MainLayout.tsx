import { Outlet } from "react-router-dom"
import Navbar from "./Navbar"
import { useEffect } from "react"
import loginServices from "../../services/login"
import { useUserStore } from "../../Hooks/useStore"
import { useWishlistStore } from "../../Hooks/useWishlistStore"

export default function MainLayout() {
  const { login, logout } = useUserStore()
  const { loadFavorites } = useWishlistStore()

  useEffect(() => {
    const init = async () => {
      const storedUser = await loginServices.restoreLogin()

      if (storedUser) {
        login(storedUser)
        await loadFavorites()
      } else {
        // Sin sesión se queda en la página: las públicas (links compartidos, correos) se ven igual
        // y las privadas mandan a /login solas (PrivateRoute), porque logout() borra el usuario guardado.
        logout()
      }
    }

    init()
  }, [])
  
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <Navbar />

      <main className="pt-16">
        <Outlet />
      </main>
    </div>
  )
}