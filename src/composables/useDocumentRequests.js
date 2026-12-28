// Pending archive / delete requests, shared by all the request buttons on a dashboard.
import { ref } from 'vue'
import supabase from '@/components/system/accomplishments/scoreboard/supabase'

const pending = ref(new Map()) // scoreboard_id -> { id, type, mine }
const loaded = ref(false)
let running = null

const fetchPending = async () => {
  const { data: userData } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('pending_for_archive')
    .select('id, scoreboard_id, owner_id, request_type')
    .eq('status', 'Pending')
  if (error) {
    console.error('Error loading requests:', error)
    return
  }
  pending.value = new Map(
    data.map((r) => [r.scoreboard_id, { id: r.id, type: r.request_type, mine: r.owner_id === userData?.user?.id }])
  )
  loaded.value = true
}

// Buttons that mount together share one query
const loadRequests = () => {
  running ??= fetchPending().finally(() => {
    running = null
  })
  return running
}

export const useDocumentRequests = () => ({ pending, loaded, loadRequests })
