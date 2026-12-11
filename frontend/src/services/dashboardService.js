import axios from 'axios'
import api from './api.js'

export function isRequestCanceled(error) {
  return axios.isCancel(error) || error?.code === 'ERR_CANCELED'
}

export async function getDashboardSummary({
  upcomingLimit,
  pastLimit,
  registrationsLimit,
  signal,
} = {}) {
  const params = {}
  if (typeof upcomingLimit === 'number') {
    params.upcoming_limit = upcomingLimit
  }
  if (typeof pastLimit === 'number') {
    params.past_limit = pastLimit
  }
  if (typeof registrationsLimit === 'number') {
    params.registrations_limit = registrationsLimit
  }

  const response = await api.get('/dashboard/summary', {
    params: Object.keys(params).length > 0 ? params : undefined,
    signal,
  })
  return response.data
}
