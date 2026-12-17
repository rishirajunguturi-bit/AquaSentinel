import axios from 'axios'

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080'

export async function fetchHealth() {
  const response = await axios.get(`${apiBaseUrl}/api/health`)
  return response.data
}
