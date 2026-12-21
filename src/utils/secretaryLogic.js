import { ref, computed, watch, onMounted } from 'vue'
import { format } from 'date-fns'
import { useRouter } from 'vue-router'
import supabase from '@/components/system/accomplishments/scoreboard/supabase'
import { useScoreboardLogic } from '@/components/system/accomplishments/scoreboard/scoreboardLogic.js'

// type_of_transaction saved in releasing_fad, keyed by the pending row's report_source.
// These are the same ids the FAD forms pass to insertReleasingFad
// (internal = 2, external = 3, support services = 4, the rest use 1).
const FAD_TYPE_ID_BY_REPORT_SOURCE = {
  'Internal Report': 2,
  'External Report': 3,
  'Citizens Charter Report': 1,
  'Support Services Report': 4,
  'External/Internal Report': 1,
  'Other Administrative Commitment Report': 1, // this page uses the Citizen Charter form
}

export function useForwardToReleasingLogic(props) {
  const router = useRouter()

  const {
    //handleDialogFormSubmit,
    //handleFormSubmit,
    formData,
    formAction,
    // isSuccess,
    refVForm,
    prescribedPeriodValues,
    insertReleasingFad,
  } = useScoreboardLogic()

  // ─────────────────────────────────────────────
  // State
  // ─────────────────────────────────────────────
  const validationError = ref('')
  const formErrorMessage = ref('')
  const isSuccess = ref(false)

  // Logged-in user / routing targets
  const userUUID = ref(null)
  const userDivisionId = ref(null)
  const DivisionChiefId = ref(null)
  const releasing_id = ref(null)

  // Level
  const levels = ['Assistant Regional Director', 'Regional Director']
  const selectedLevel = ref('')

  // Date / time forwarded
  const selDateForwarded = ref(null)
  const dateForwardedDialog = ref(false)
  const dateForwardedValue = ref(format(new Date(), 'yyyy-MM-dd'))
  const selectedTimeForwarded = ref(format(new Date(), 'HH:mm'))
  const timeDialogForwarded = ref(false)
  const formattedDateForwarded = computed(() =>
    selDateForwarded.value ? format(new Date(selDateForwarded.value), 'yyyy-MM-dd') : ''
  )

  // Downtime
  const downtimeChecker = ref(false)
  const downtimeValue = ref(null)
  const remark = ref(null)
  const downtimeFlag = ref(0)
  const type_of_downtime = ref([])

  // "ARD not available" dialog
  const showDialog = ref(false)
  const ard_remark = ref(null)

  const scoreboardId = props.scoreboardId

  // ─────────────────────────────────────────────
  // Initial form data (from props)
  // ─────────────────────────────────────────────
  formData.dateReceivedRecordSection = ref(format(new Date(), 'yyyy-MM-dd'))
  formData.dmsReferenceNumber = props.dmsReferenceNumber
  formData.dateReceived = props.dateReceived
  formData.agencyName = props.agencyName
  formData.scoreboardId = props.scoreboardId
  formData.processId = props.processId

  watch(downtimeChecker, (newVal) => {
    downtimeFlag.value = newVal ? 1 : 0
  })

  // ─────────────────────────────────────────────
  // Data fetching
  // ─────────────────────────────────────────────
  const fetchLoggedInUser = async () => {
    const { data, error } = await supabase.auth.getUser()
    if (error) {
      console.error('Error fetching user:', error)
      return
    }
    userUUID.value = data?.user?.id
    console.log('✅ User UUID:', userUUID.value)
  }

  const fetchUserDivisionId = async () => {
    if (!userUUID.value) {
      console.error('User UUID is not available.')
      return
    }

    const { data, error } = await supabase
      .from('technical_division_user')
      .select('td_id')
      .eq('user_id', userUUID.value)
      .single()

    if (error) {
      console.error('Error fetching division ID:', error)
      return
    }
    userDivisionId.value = data?.td_id
    console.log('✅ Retrieved User Division ID:', userDivisionId.value)
  }

  const fetchDivisionChiefId = async () => {
    if (!userDivisionId.value) {
      console.error('User Division ID is not available.')
      return
    }

    const { data, error } = await supabase
      .from('technical_division_user_roles')
      .select('user_id')
      .eq('user_role', 'Division Chief')
      .eq('division_id', userDivisionId.value)

    if (error) {
      console.error('Error fetching division chief ID:', error)
      return
    }

    if (data.length === 0) {
      console.warn('No Division Chief found for this division.')
      return
    }

    DivisionChiefId.value = data[0].user_id
    console.log('✅ Retrieved User Division Chief ID:', DivisionChiefId.value)
  }

  const fetchReleasingId = async () => {
  
    const { data, error } = await supabase
      .from('user_profile_role')
      .select('user_id')
      .eq('user_role', 'Releasing Data')
      .single()

    if (error) {
      console.error('Error fetching releasing ID:', error)
      return
    }
    releasing_id.value = data?.user_id
    console.log('✅ Retrieved User releasing ID:', releasing_id.value)
    alert(releasing_id.value);
  }

  const fetchTypeOfDowntime = async () => {
    try {
      const { data, error } = await supabase.from('type_of_downtime').select('id, name')
      if (error) {
        console.error('Error fetching Type of Downtime:', error)
        return
      }
      type_of_downtime.value = data.map((item) => ({
        title: item.name,
        value: item.id,
      }))
      console.log('Fetched Downtime Types:', data)
    } catch (err) {
      console.error('Unexpected error fetching Type of downtime:', err)
    }
  }

  onMounted(async () => {
    formData.dateForwarded = dateForwardedValue.value
    fetchTypeOfDowntime()
    await fetchLoggedInUser()
    await fetchUserDivisionId()
    await fetchDivisionChiefId()
    await fetchReleasingId()
    selectedTimeForwarded.value = format(new Date(), 'HH:mm')
  })

  // ─────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────

  // Validates date + time and returns "yyyy-MM-ddTHH:mm:00", or null if invalid.
  const buildCombinedDateTime = () => {
    console.log('Date selected: ', selDateForwarded.value)

    if (!selDateForwarded.value) {
      validationError.value = '❌ Date Forwarded is required.'
      return null
    }
    if (!selectedTimeForwarded.value) {
      validationError.value = '❌ Time Forwarded is required.'
      return null
    }

    const dateForFormatting = format(new Date(selDateForwarded.value), 'yyyy-MM-dd')
    const combinedDateTime = `${dateForFormatting}T${selectedTimeForwarded.value}:00`
    console.log('📅 Combined DateTime:', combinedDateTime)
    return combinedDateTime
  }

  // ─────────────────────────────────────────────
  // Submit: "Submit to Releasing"
  // ─────────────────────────────────────────────
  const markProcessAccepted = async (combinedDateTime) => {
    const { data, error } = await supabase
      .from('scoreboard_technical_process')
      .update({
        date_forwarded: combinedDateTime,
        level: selectedLevel.value,
        status: 'Accepted',
      })
      .eq('id', formData.processId)
      .select()

    if (error) throw error
    if (!data || data.length === 0) {
      throw new Error('Update failed: No matching process ID found.')
    }
  }
 const markProcessAcceptedFAD = async (combinedDateTime) => {
    const { data, error } = await supabase
      .from('scoreboard_fad_process')
      .update({
        date_forwarded: combinedDateTime,
        level: selectedLevel.value,
        status: 'Accepted',
      })
      .eq('id', formData.processId)
      .select()

    if (error) throw error
    if (!data || data.length === 0) {
      throw new Error('Update failed: No matching process ID found.')
    }
  }
  const insertDowntime = async () => {
    console.log('Downtime ', downtimeValue.value)
    console.log('Remark:', remark.value)

    const { error, data } = await supabase
      .from('technical_downtime')
      .insert([
        {
          downtime: downtimeValue.value,
          process_id: formData.processId,
          remark: remark.value,
        },
      ])
      .select()

    console.log('Insert response:', data, error)
    if (error) throw error

    console.log('New technical_individual_downtime ID:', data[0]?.id)
    isSuccess.value = true
  }

  const createReleasingEntry = async (combinedDateTime) => {
    const { error, data } = await supabase
      .from('scoreboard_technical_process')
      .insert([
        {
          scoreboard_id: formData.scoreboardId,
          status: 'Pending',
          owner_id: releasing_id.value,
          from_id: userUUID.value,
          level: 'Releasing',
          date_received: combinedDateTime,
          date_forwarded: null,
        },
      ])
      .select()

    console.log('Insert response:', data, error)
    if (error) {
      console.error('Insert error:', error)
      throw error
    }
  }

  const handleFormSubmit = async () => {
    if (!selectedLevel.value) {
      validationError.value = '❌ A process level must be selected'
      return
    }

    const combinedDateTime = buildCombinedDateTime()
    if (!combinedDateTime) return

    validationError.value = ''
    formErrorMessage.value = ''

    console.log('Scoreboard ID is ', scoreboardId)

    try {
      await markProcessAccepted(combinedDateTime)

      if (downtimeFlag.value === 1) {
        await insertDowntime()
      }

      await createReleasingEntry(combinedDateTime)
      isSuccess.value = true
    } catch (err) {
      formErrorMessage.value = err.message || 'Failed to submit the form.'
      // The page's error dialog watches formAction, so show the error there too.
      formAction.value.formErrorMessage = formErrorMessage.value
    }
  }

  const handleFormSubmitFAD = async () => {
    if (!selectedLevel.value) {
      validationError.value = '❌ A process level must be selected'
      return
    }

    // Work out the type of transaction first, so nothing is written if it is unknown.
    const typeId = FAD_TYPE_ID_BY_REPORT_SOURCE[props.reportSource]
    if (!typeId) {
      validationError.value = `❌ Unknown report source "${props.reportSource ?? ''}", cannot send to Releasing`
      return
    }

    const combinedDateTime = buildCombinedDateTime()
    if (!combinedDateTime) return

    validationError.value = ''
    formErrorMessage.value = ''

    console.log('Scoreboard ID is ', scoreboardId)

    try {
      await markProcessAcceptedFAD(combinedDateTime)

      if (downtimeFlag.value === 1) {
        await insertDowntime()
      }

      // Adds the Pending row to releasing_fad, which the Releasing FAD page reads.
      await insertReleasingFad({
        scoreboardId: formData.scoreboardId,
        dateForwarded: combinedDateTime,
        userUUID,
        typeId,
      })
      isSuccess.value = true
    } catch (err) {
      formErrorMessage.value = err.message || 'Failed to submit the form.'
      // The page's error dialog watches formAction, so show the error there too.
      formAction.value.formErrorMessage = formErrorMessage.value
    }
  }
  // ─────────────────────────────────────────────
  // "ARD not available" confirmation
  // ─────────────────────────────────────────────
  const confirmedfunction = async () => {
    const combinedDateTime = buildCombinedDateTime()
    if (!combinedDateTime) return

    try {
      const updateData = {
        status: 'Forwarded',
        date_forwarded: combinedDateTime,
        level: levels.value, // TODO: `levels` is a plain array, so `.value` is undefined
      }

      const { data: updatedRows, error: updateError } = await supabase
        .from('secretary_technical')
        .update(updateData)
        .eq('scoreboard_id', props.scoreboardId)
        .select()

      if (updateError) {
        console.error('❌ Update error (secretary-technical):', updateError)
        throw new Error('Failed to update secretary-technical.')
      }

      console.log('✅ Updated secretary_technical', updatedRows)
      alert('Successfully Updated DMS')
    } catch (err) {
      console.error('❌ Caught error in updating secretay_technical:', err)
      formErrorMessage.value =
        err.message || 'An unknown error occurred while submitting the form.'
    }
  }

  // ─────────────────────────────────────────────
  // Navigation
  // ─────────────────────────────────────────────
  const routePage = async () => {
    router.push('/dashboard')
  }

  // ─────────────────────────────────────────────
  // Everything the template needs
  // ─────────────────────────────────────────────
  return {
    // from useScoreboardLogic
    refVForm,
    formAction,
    prescribedPeriodValues,

    // state
    validationError,
    isSuccess,
    levels,
    selectedLevel,
    selDateForwarded,
    dateForwardedDialog,
    formattedDateForwarded,
    selectedTimeForwarded,
    timeDialogForwarded,
    downtimeChecker,
    downtimeValue,
    remark,
    showDialog,
    ard_remark,

    // actions
    handleFormSubmit,
    handleFormSubmitFAD,
    confirmedfunction,
    routePage,
  }
}
