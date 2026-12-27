// Guards against saving the same transaction twice.
import { ref } from 'vue'

// Ignores repeat clicks while a save is still running. Bind `busy` to the buttons.
export const useBusy = () => {
  const busy = ref(false)
  const once = (action) => async (...args) => {
    if (busy.value) return
    busy.value = true
    try {
      return await action(...args)
    } finally {
      busy.value = false
    }
  }
  return { busy, once }
}

const ALREADY_DONE =
  'This step is no longer pending. It may already have been submitted. Please go back to the dashboard and refresh the list.'

// Closes a step, adds the next one, then saves the related records.
//  match   : which row(s) to close, e.g. { id: 5 }
//  changes : what to set on them
//  from    : the values `column` must still have; otherwise nothing is saved
//  next    : creates the following step; if it fails the closed step is reopened
//  extras  : [{ label, run }] saved last (downtime, documents, ...)
export const moveStep = async (
  client,
  { table, match, changes, column = 'status', from = ['Pending', 'Pending-Returned'], next, extras = [] },
) => {
  const keys = Object.entries(match)
  if (keys.some(([, value]) => value === undefined || value === null || value === '')) {
    throw new Error('Missing record ID. Please go back to the dashboard and open the item again.')
  }
  const filtered = (query) => keys.reduce((q, [key, value]) => q.eq(key, value), query)

  // Remember the old values so the step can be reopened
  const before = await filtered(client.from(table).select('*')).in(column, from)
  if (before.error) throw before.error
  if (!before.data?.length) throw new Error(ALREADY_DONE)

  // Only updates rows that are still pending, so a second submit changes nothing
  const closed = await filtered(client.from(table).update(changes)).in(column, from).select()
  if (closed.error) throw closed.error
  if (!closed.data?.length) throw new Error(ALREADY_DONE)

  if (next) {
    try {
      const result = await next()
      if (result?.error) throw result.error
    } catch (err) {
      for (const row of before.data) {
        const old = Object.fromEntries(Object.keys(changes).map((key) => [key, row[key]]))
        const reopen = client.from(table).update(old)
        const undone = await (row.id != null ? reopen.eq('id', row.id) : filtered(reopen).eq(column, changes[column]))
        if (undone.error) {
          throw new Error(`${err.message} The current step could not be reopened; please tell the administrator.`)
        }
      }
      throw err
    }
  }

  const failed = []
  for (const { label, run } of extras) {
    try {
      const result = await run()
      if (result?.error) throw result.error
    } catch (err) {
      failed.push(`${label} (${err.message})`)
    }
  }
  if (failed.length) {
    throw new Error(
      `The DMS was submitted, but this was not saved: ${failed.join(', ')}. Do not submit again; please tell the administrator.`,
    )
  }
}

// Asks before saving a DMS reference number that was already received. True = go ahead.
export const confirmNewReference = async (client, table, reference) => {
  const wanted = String(reference ?? '').trim()
  if (!wanted) return true
  const { data, error } = await client
    .from(table)
    .select('dms_reference_number')
    .ilike('dms_reference_number', `%${wanted.replace(/[\\%_]/g, '\\$&')}%`)
  if (error) {
    console.error('Could not check the reference number:', error)
    return true
  }
  const exists = (data ?? []).some(
    (row) => String(row.dms_reference_number).trim().toUpperCase() === wanted.toUpperCase(),
  )
  return !exists || window.confirm(`DMS reference number ${wanted} was already received.\n\nSave it again anyway?`)
}
