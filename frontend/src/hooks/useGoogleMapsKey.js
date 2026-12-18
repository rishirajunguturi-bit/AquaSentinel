import { useEffect, useState } from 'react'
import axiosClient from '../api/axiosClient.js'

const ENV_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''

export function useGoogleMapsKey() {
  const [mapsKey, setMapsKey] = useState(ENV_KEY)

  useEffect(() => {
    if (ENV_KEY) return
    let active = true
    axiosClient
      .get('/api/health/maps-key')
      .then((res) => {
        if (active && res.data?.apiKey) {
          setMapsKey(res.data.apiKey)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return mapsKey
}
