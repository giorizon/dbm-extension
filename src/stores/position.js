import { ref } from 'vue'
import { defineStore } from 'pinia'
import { supabaseAdmin } from '@/utils/supabase'

export const usedbStore = defineStore('position', () => {
  // States
  const positionTable = ref([])
  const positionTotal = ref(0)

  // Reset State Action
  function $reset() {
    positionTable.value = []
    positionTotal.value = 0
  }

  // Retrieve Position
  async function getPositionTable({ page, itemsPerPage }) { 
    const from = (page - 1) * itemsPerPage
    const to = page * itemsPerPage - 1

    const { data, error, count } = await supabaseAdmin
      .from('view_position')
      .select('*', { count: 'exact' })
      .order('pos_name', { ascending: true })
      .range(from, to)

    if (error) {
      console.error('Error fetching division:', error.message)
      return
    }

    positionTable.value = data
    positionTotal.value = count
  }

  // Add Agency
 async function addPosition({ positionName }) {
  const { data, error } = await supabaseAdmin
    .from('position')
    .insert([{ name: positionName }])

  if (!error) {
    await getPositionTable({ page: 1, itemsPerPage: 10 })
  }

  return { data, error }
}

  // Update Position
async function updatePosition({ id, positionName }) {
  if (!id) {
    return { error: { message: 'ID is required.' } }
  }
  return await supabaseAdmin
    .from('position')
    .update({ name: positionName }) // DB column
    .eq('id', id)
    .single()
  
}
  // A personnel can only be linked to one position. Returns { error } if this
  // personnel already has a link row (other than the one being edited, exceptId).
  async function checkUserNotAssigned(user_id, exceptId = null) {
    let query = supabaseAdmin.from('pos_user_profile').select('id').eq('user_id', user_id)
    if (exceptId) query = query.neq('id', exceptId)

    const { data, error } = await query
    if (error) return { error }
    if (data.length > 0) {
      return { error: { message: 'This personnel is already assigned to a position.' } }
    }
    return { error: null }
  }

  // Update Position Personnel link (pos_user_profile).
  // A position with no personnel yet has no link row (view_position.pup_id is null),
  // so there is nothing to update: create the link instead.
  async function updateUserPosition({ id, pos_id, user_id }, tableOptions) {
    if (!id) {
      return await addUserPosition({ pos_id, user_id }, tableOptions)
    }

    const check = await checkUserNotAssigned(user_id, id)
    if (check.error) return check

    const { data, error } = await supabaseAdmin
      .from('pos_user_profile')
      .update({ pos_id, user_id })
      .eq('id', id)
      .select()

    if (error) {
      console.error('Error updating position personnel:', error.message)
      return { data, error }
    }
    if (!data || data.length === 0) {
      return { error: { message: 'Update failed: no matching record found.' } }
    }

    await getPositionTable(tableOptions ?? { page: 1, itemsPerPage: 10 })
    return { data, error: null }
  }
  // Delete Position
  async function deletePosition(id) {
    return await supabaseAdmin.from('position').delete().eq('id', id)
  }


    //Assign Personnel to a position
    async function addUserPosition(formData, tableOptions) {
    const { pos_id, user_id } = formData

    const check = await checkUserNotAssigned(user_id)
    if (check.error) return check

    const { data, error } = await supabaseAdmin.from('pos_user_profile').insert([{ pos_id, user_id }])

    if (error) {
      console.error('Error assigning  Position to Personnel:', error.message)
      return { data, error }
    }

    // Refresh the position table with the new assignment
    await getPositionTable(tableOptions ?? { page: 1, itemsPerPage: 10 })

    return { data, error: null }
  }

  
  //Assign User to Division
    async function assignUserPosition(formData) {
    const { pos_id, user_id } = formData
    const { data, error } = await supabaseAdmin.from('pos_user_profile').insert([{ pos_id, user_id }])

    if (error) {
      console.error('Error assigning position to personnel:', error.message)
      return
    }

    // Refresh the agencies table with updated data

    return data
  }

  return {
    positionTable,
    positionTotal,
    $reset,
    getPositionTable,
    addPosition,
    updatePosition,
    deletePosition,
    addUserPosition,
    updateUserPosition,
    assignUserPosition
  }
})
