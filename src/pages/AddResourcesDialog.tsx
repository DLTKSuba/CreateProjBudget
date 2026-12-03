import { useEffect, useRef, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { Button } from '../components/harmony/Button'
import { ButtonGroup } from '../components/harmony/ButtonGroup'
import { Checkbox } from '../components/harmony/Checkbox'
import { Dialog } from '../components/harmony/Dialog'
import { Dropdown } from '../components/harmony/Dropdown'
import { Icon } from '../components/harmony/Icon'
import { Table } from '../components/harmony/Table'
import './AddResourcesDialog.css'

export type BulkResource = {
  id: string
  hoursType: string
  idType: string
  name: string
  matchPct?: number
}

type DraftResource = {
  hoursType: string
  idType: string
  query: string
  /** Only set once a suggestion is picked; typing clears it. */
  name: string
}

const ADVANCED_SEARCH_SOURCE = 'advanced-search'

const RESOURCE_SOURCE_OPTIONS = [
  { value: 'project-workforce', label: 'Pre-populate from project workforce' },
  { value: 'actuals', label: 'Pre-populate from actuals', disabled: true },
  { value: ADVANCED_SEARCH_SOURCE, label: 'Advanced search' },
]

const SEARCH_TABS = [
  { id: 'search', label: 'Search' },
  { id: 'requisition', label: 'Create Requisition' },
] as const

type SearchTab = (typeof SEARCH_TABS)[number]['id']

const RESOURCE_TYPES = [
  { id: 'employee', label: 'Employee' },
  { id: 'contractor', label: 'Contractor' },
  { id: 'vendor', label: 'Vendor' },
  { id: 'vendor-employee', label: 'Vendor Employee' },
] as const

const ITAR_OPTIONS = [
  { value: 'Yes', label: 'Yes' },
  { value: 'No', label: 'No' },
]

/* Row-major, three per row; null leaves the slot empty. */
const SEARCH_CRITERIA_LAYOUT: (string | null)[] = [
  'ITAR Required',
  'Location',
  'US Citizenship Required',
  'Manager',
  'Home Organization',
  'Labor Code',
  'Skills',
  'Credentials',
  'Clearance',
  'Trainings',
  'Socioeconomic status',
  null,
  'Courses',
  'NAICS',
  null,
]

const NO_RESULTS_MESSAGE =
  'There are no resources, add or refine your search criteria to find resources.'

const NO_REQUISITIONS_MESSAGE =
  'There are no requisitions generated. Use the form above to add requisitions.'

/* Row-major, two per row. Job Title takes a code and a name side by side. */
const REQUISITION_FIELDS = [
  { key: 'jobId', label: 'Job ID' },
  { key: 'workersCompensation', label: 'Workers Compensation' },
  { key: 'jobTitle', label: 'Job Title', paired: true },
  { key: 'compensationPlan', label: 'Compensation Plan' },
  { key: 'organization', label: 'Organization' },
  { key: 'employeeType', label: 'Employee Type' },
  { key: 'hrOrganization', label: 'HR Organization' },
  { key: 'rateType', label: 'Rate Type' },
  { key: 'taxableEntity', label: 'Taxable Entity' },
  { key: 'rateType2', label: 'Rate Type' },
  { key: 'openings', label: '# Of Openings' },
  { key: 'rateType3', label: 'Rate Type' },
]

const REQUISITION_ID_TYPE = 'Employee Req'
const FIRST_REQUISITION_ID = 1001
const SELECTED_ID_TYPE_PLACEHOLDER = 'Value'
const JOB_TITLE_PREFILL = { jobTitle: 'Corp', jobTitleName: 'Carpenter' }

/* Selected Resources already holds these when Create Requisition opens. Ones that
   are already on the budget are skipped on Add. */
const REQUISITION_SEEDED_SELECTION: BulkResource[] = [
  'Tiya',
  'Jason',
  'Carlo',
  'Bushra',
  'Penelope',
].map((name) => ({
  id: `res-${name.toLowerCase()}`,
  hoursType: 'Staff Hours',
  idType: SELECTED_ID_TYPE_PLACEHOLDER,
  name,
}))

const HOURS_TYPE_OPTIONS = [
  { value: 'Staff Hours', label: 'Staff Hours' },
  { value: 'Overtime Hours', label: 'Overtime Hours' },
]

const ID_TYPE_OPTIONS = [
  { value: 'Employee', label: 'Employee' },
  { value: 'General Labor Category', label: 'General Labor Category' },
  { value: 'Generic Staff', label: 'Generic Staff' },
  { value: 'Key Entry', label: 'Key Entry' },
  { value: 'Project Labor Category', label: 'Project Labor Category' },
]

const NAME_DIRECTORY = [
  'Ingrella, Ian',
  'Iverson, Isla',
  'Adeyemi, Ada',
  'Brennan, Liam',
  'Chen, Mei',
  'Duarte, Rafael',
  'Lindqvist, Elsa',
  'Moreau, Ines',
  'Okafor, Chidi',
  'Patel, Rohan',
]

const MAX_NAME_SUGGESTIONS = 5

const EMPTY_DRAFT: DraftResource = {
  hoursType: HOURS_TYPE_OPTIONS[0].value,
  idType: '',
  query: '',
  name: '',
}

const PROJECT_WORKFORCE: BulkResource[] = (
  [
    ['Jason', 70],
    ['Carlo', 70],
    ['Bushra', 70],
    ['Penelope', 70],
    ['Emaan', 70],
    ['Niara', 70],
    ['June', 70],
    ['Abaigail', 70],
    ['Priya', 70],
    ['Laurie', 70],
    ['Tiya', 70],
    ['Soren', 70],
    ['Sara', 70],
  ] as const
).map(([name, matchPct]) => ({
  id: `res-${name.toLowerCase()}`,
  hoursType: 'Staff Hours',
  idType: 'Employee',
  name,
  matchPct,
}))

const matchesNameQuery = (name: string, query: string) => {
  const needle = query.trim().toLowerCase()
  if (!needle) return false
  return name
    .toLowerCase()
    .split(/[\s,]+/)
    .some((part) => part.startsWith(needle))
}

export interface AddResourcesDialogProps {
  open: boolean
  /** Resources already on the budget; they are left out of the available list. */
  existingResourceIds: string[]
  onClose: () => void
  onAdd: (resources: BulkResource[]) => void
}

export function AddResourcesDialog({
  open,
  existingResourceIds,
  onClose,
  onAdd,
}: AddResourcesDialogProps) {
  const [source, setSource] = useState(RESOURCE_SOURCE_OPTIONS[0].value)
  const [selected, setSelected] = useState<BulkResource[]>([])
  const [checkedAvailable, setCheckedAvailable] = useState<string[]>([])
  const [checkedSelected, setCheckedSelected] = useState<string[]>([])
  const [draft, setDraft] = useState<DraftResource | null>(null)
  const [hiddenNames, setHiddenNames] = useState<string[]>([])
  const [searchTab, setSearchTab] = useState<SearchTab>('search')
  const [resourceTypes, setResourceTypes] = useState<string[]>([])
  const [itarRequired, setItarRequired] = useState('')
  const [usCitizenshipRequired, setUsCitizenshipRequired] = useState(false)
  const [criteria, setCriteria] = useState<Record<string, string>>({})
  /** Resource types the last Find Resources ran with; null until a search runs. */
  const [searchedTypes, setSearchedTypes] = useState<string[] | null>(null)
  const [requisitionForm, setRequisitionForm] = useState<Record<string, string>>({})
  const [requisitions, setRequisitions] = useState<BulkResource[]>([])
  const [requisitionCount, setRequisitionCount] = useState(0)
  const availableGroupRef = useRef<HTMLFieldSetElement>(null)

  /* The form can push the results below the fold, so bring the new requisition into view. */
  useEffect(() => {
    if (requisitionCount === 0) return
    availableGroupRef.current
      ?.querySelector('.add-resources-dialog__table tbody tr:last-child')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [requisitionCount])

  const isAdvancedSearch = source === ADVANCED_SEARCH_SOURCE
  const isRequisitionTab = isAdvancedSearch && searchTab === 'requisition'
  const pool = PROJECT_WORKFORCE.filter((resource) => !existingResourceIds.includes(resource.id))
  /* The workforce is all employees, so only an Employee search turns them up. */
  const searchPool = isRequisitionTab
    ? requisitions
    : isAdvancedSearch
      ? searchedTypes?.includes('employee')
        ? pool
        : []
      : pool
  const available = searchPool.filter(
    (resource) => !selected.some((added) => added.id === resource.id),
  )
  const hasSelectedRequisition = selected.some((row) => row.hoursType === REQUISITION_ID_TYPE)
  const draftComplete = Boolean(draft?.idType && draft.name)

  const nameSuggestions =
    draft && !draft.name
      ? NAME_DIRECTORY.filter(
          (name) => !hiddenNames.includes(name) && matchesNameQuery(name, draft.query),
        ).slice(0, MAX_NAME_SUGGESTIONS)
      : []

  const updateDraft = (patch: Partial<DraftResource>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current))

  const reset = () => {
    setSelected([])
    setCheckedAvailable([])
    setCheckedSelected([])
    setDraft(null)
    setHiddenNames([])
    setSource(RESOURCE_SOURCE_OPTIONS[0].value)
    resetSearch()
  }

  const resetSearch = () => {
    setSearchTab('search')
    setResourceTypes([])
    setItarRequired('')
    setUsCitizenshipRequired(false)
    setCriteria({})
    setSearchedTypes(null)
    setRequisitionForm({})
    setRequisitions([])
    setRequisitionCount(0)
  }

  const changeSearchTab = (tab: SearchTab) => {
    setSearchTab(tab)
    setCheckedAvailable([])
    if (tab === 'requisition' && selected.length === 0) {
      setSelected(REQUISITION_SEEDED_SELECTION)
    }
  }

  const updateRequisitionField = (key: string, value: string) =>
    setRequisitionForm((form) => ({ ...form, [key]: value }))

  const prefillJobTitle = () =>
    setRequisitionForm((form) =>
      form.jobTitle || form.jobTitleName ? form : { ...form, ...JOB_TITLE_PREFILL },
    )

  const generateRequisition = () => {
    const id = String(FIRST_REQUISITION_ID + requisitionCount)
    setRequisitionCount((count) => count + 1)
    const requisition: BulkResource = {
      id: `req-${id}`,
      hoursType: REQUISITION_ID_TYPE,
      idType: REQUISITION_ID_TYPE,
      name:
        requisitionForm.jobTitleName?.trim() ||
        requisitionForm.jobTitle?.trim() ||
        'New Requisition',
    }
    setRequisitions((rows) => [...rows, requisition])
    setCheckedAvailable([requisition.id])
    setRequisitionForm({})
  }

  const changeSource = (value: string) => {
    setSource(value)
    setCheckedAvailable([])
    setDraft(null)
    resetSearch()
  }

  const toggleResourceType = (id: string) =>
    setResourceTypes((types) =>
      types.includes(id) ? types.filter((type) => type !== id) : [...types, id],
    )

  const findResources = () => {
    setCheckedAvailable([])
    setSearchedTypes(resourceTypes)
  }

  const close = () => {
    reset()
    onClose()
  }

  /* Added rows always go to the top of Selected Resources. */
  const addSelected = () => {
    const moved = available.filter((resource) => checkedAvailable.includes(resource.id))
    if (isRequisitionTab) {
      setSelected((rows) => [
        ...moved.map((requisition) => ({ ...requisition, idType: SELECTED_ID_TYPE_PLACEHOLDER })),
        ...rows,
      ])
      setRequisitions((rows) => rows.filter((row) => !checkedAvailable.includes(row.id)))
    } else {
      const drafted: BulkResource[] =
        draft && draftComplete
          ? [
              {
                id: `res-new-${draft.name.toLowerCase().replace(/[^a-z]+/g, '-')}-${Date.now()}`,
                hoursType: draft.hoursType,
                idType: draft.idType,
                name: draft.name,
              },
            ]
          : []
      if (drafted.length > 0) setDraft(null)
      setSelected((rows) => [...drafted, ...moved, ...rows])
    }
    setCheckedAvailable([])
    setCheckedSelected([])
  }

  const removeSelected = () => {
    setSelected((rows) => rows.filter((row) => !checkedSelected.includes(row.id)))
    setCheckedSelected([])
  }

  const confirm = () => {
    onAdd(selected.filter((resource) => !existingResourceIds.includes(resource.id)))
    close()
  }

  const draftRow = draft ? (
    <tr className="add-resources-dialog__draft-row">
      <td className="add-resources-dialog__check-col" />
      <td>
        <Dropdown
          className="add-resources-dialog__cell-dropdown"
          options={HOURS_TYPE_OPTIONS}
          value={draft.hoursType}
          onChange={(value) => updateDraft({ hoursType: value })}
        />
      </td>
      <td>
        <Dropdown
          className="add-resources-dialog__cell-dropdown"
          options={ID_TYPE_OPTIONS}
          value={draft.idType || undefined}
          placeholder="Select"
          onChange={(value) => updateDraft({ idType: value })}
        />
      </td>
      <td>
        <div className="add-resources-dialog__name-search">
          <input
            type="text"
            className="add-resources-dialog__name-input"
            aria-label="Search name"
            autoFocus
            value={draft.name || draft.query}
            onChange={(event) => updateDraft({ query: event.target.value, name: '' })}
          />
          <Icon name="magnifying-glass" size="sm" className="add-resources-dialog__name-icon" />
          {nameSuggestions.length > 0 ? (
            <ul className="add-resources-dialog__suggestions" role="listbox" aria-label="Names">
              {nameSuggestions.map((name) => (
                <li key={name} className="add-resources-dialog__suggestion" role="option" aria-selected={false}>
                  <button
                    type="button"
                    className="add-resources-dialog__suggestion-name"
                    onClick={() => updateDraft({ name, query: name })}
                  >
                    {name}
                  </button>
                  <button
                    type="button"
                    className="add-resources-dialog__suggestion-icon"
                    aria-label={`Remove ${name} from suggestions`}
                    onClick={() => setHiddenNames((names) => [...names, name])}
                  >
                    <Icon name="trash" size="xs" />
                  </button>
                  <span
                    className="add-resources-dialog__suggestion-icon"
                    role="img"
                    aria-label={`${name}, ${draft.idType || 'resource'}`}
                    title={`${name} · ${draft.idType || 'Select an ID Type'}`}
                  >
                    <Icon name="information-circle" size="xs" />
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </td>
      <td />
    </tr>
  ) : null

  return (
    <Dialog
      id="add-resources-dialog"
      title="Add Resources"
      open={open}
      onClose={close}
      className="add-resources-dialog"
      footer={
        <div className="add-resources-dialog__footer-actions">
          <Button size="sm" disabled={selected.length === 0} onClick={confirm}>
            Add
          </Button>
          <Button size="sm" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="add-resources-dialog__layout">
        <fieldset className="add-resources-dialog__group" ref={availableGroupRef}>
          <legend>Available Resources</legend>
          <Dropdown
            className="add-resources-dialog__source"
            options={RESOURCE_SOURCE_OPTIONS}
            value={source}
            triggerFixedWidth="15rem"
            onChange={changeSource}
          />
          {isAdvancedSearch ? (
            <section className="add-resources-dialog__search" aria-label="Advanced search">
              <div className="add-resources-dialog__search-tabs">
                <ButtonGroup variant="default" size="sm" className="add-resources-dialog__segments">
                  {SEARCH_TABS.map((tab) => (
                    <Button
                      key={tab.id}
                      size="sm"
                      buttonType="theme"
                      variant={searchTab === tab.id ? 'primary' : 'outline'}
                      aria-pressed={searchTab === tab.id}
                      onClick={() => changeSearchTab(tab.id)}
                    >
                      {tab.label}
                    </Button>
                  ))}
                </ButtonGroup>
              </div>
              {searchTab === 'search' ? (
                <div className="add-resources-dialog__search-body">
                  <h3 className="add-resources-dialog__search-heading">Search by Resource Type</h3>
                  <div className="add-resources-dialog__resource-types">
                    {RESOURCE_TYPES.map((type) => (
                      <Checkbox
                        key={type.id}
                        label={type.label}
                        checked={resourceTypes.includes(type.id)}
                        onChange={() => toggleResourceType(type.id)}
                      />
                    ))}
                  </div>
                  <h3 className="add-resources-dialog__search-heading">Other Criteria</h3>
                  <div className="add-resources-dialog__criteria">
                    {SEARCH_CRITERIA_LAYOUT.map((field, index) => {
                      if (field === null) {
                        return <div key={`empty-${index}`} className="add-resources-dialog__criterion" />
                      }
                      if (field === 'US Citizenship Required') {
                        return (
                          <div key={field} className="add-resources-dialog__criterion">
                            <Checkbox
                              label={field}
                              checked={usCitizenshipRequired}
                              onChange={(event) => setUsCitizenshipRequired(event.target.checked)}
                            />
                          </div>
                        )
                      }
                      return (
                        <label key={field} className="add-resources-dialog__criterion">
                          <span className="add-resources-dialog__criterion-label">{field}</span>
                          {field === 'ITAR Required' ? (
                            <Dropdown
                              className="add-resources-dialog__cell-dropdown"
                              options={ITAR_OPTIONS}
                              value={itarRequired || undefined}
                              placeholder=" "
                              onChange={setItarRequired}
                            />
                          ) : (
                            <span className="add-resources-dialog__name-search">
                              <input
                                type="text"
                                className="add-resources-dialog__name-input add-resources-dialog__criterion-input"
                                value={criteria[field] ?? ''}
                                onChange={(event) =>
                                  setCriteria((current) => ({ ...current, [field]: event.target.value }))
                                }
                              />
                              <Icon
                                name="magnifying-glass"
                                size="sm"
                                className="add-resources-dialog__name-icon"
                              />
                            </span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                  <div>
                    <Button size="sm" onClick={findResources}>
                      Find Resources
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="add-resources-dialog__search-body">
                  <div className="add-resources-dialog__criteria add-resources-dialog__criteria--requisition">
                    {REQUISITION_FIELDS.map((field) => (
                      <label key={field.key} className="add-resources-dialog__criterion">
                        <span className="add-resources-dialog__criterion-label">{field.label}</span>
                        <span className="add-resources-dialog__criterion-inputs">
                          <RequisitionInput
                            label={field.paired ? `${field.label} code` : field.label}
                            value={requisitionForm[field.key] ?? ''}
                            onChange={(value) => updateRequisitionField(field.key, value)}
                            onActivate={field.paired ? prefillJobTitle : undefined}
                          />
                          {field.paired ? (
                            <RequisitionInput
                              label={`${field.label} name`}
                              value={requisitionForm[`${field.key}Name`] ?? ''}
                              onChange={(value) => updateRequisitionField(`${field.key}Name`, value)}
                              onActivate={prefillJobTitle}
                            />
                          ) : null}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div>
                    <Button size="sm" onClick={generateRequisition}>
                      Generate Requisition
                    </Button>
                  </div>
                </div>
              )}
            </section>
          ) : null}
          <div className="add-resources-dialog__toolbar">
            <Button
              size="sm"
              variant="secondary"
              disabled={available.length === 0}
              onClick={() => setCheckedAvailable(available.map((resource) => resource.id))}
            >
              Select All
            </Button>
            <div className="add-resources-dialog__toolbar-end">
              {isAdvancedSearch ? null : (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={draft !== null}
                  onClick={() => setDraft(EMPTY_DRAFT)}
                >
                  New
                </Button>
              )}
              <Button size="sm" variant="outline" icon="chevron-down" iconPosition="right">
                Query
              </Button>
            </div>
          </div>
          <ResourceTable
            label="Available resources"
            rows={available}
            checkedIds={checkedAvailable}
            onCheckedChange={setCheckedAvailable}
            leadingRow={isRequisitionTab ? null : draftRow}
            variant={isRequisitionTab ? 'requisition' : 'resource'}
            emptyMessage={
              isRequisitionTab
                ? NO_REQUISITIONS_MESSAGE
                : isAdvancedSearch
                  ? NO_RESULTS_MESSAGE
                  : undefined
            }
          />
        </fieldset>

        <div className="add-resources-dialog__transfer">
          <Button
            size="sm"
            variant="secondary"
            disabled={checkedAvailable.length === 0 && !draftComplete}
            onClick={addSelected}
          >
            Add Selected
          </Button>
        </div>

        <fieldset className="add-resources-dialog__group">
          <legend>Selected Resources</legend>
          <div className="add-resources-dialog__toolbar">
            <Button
              size="sm"
              variant="secondary"
              disabled={checkedSelected.length === 0}
              onClick={removeSelected}
            >
              Delete
            </Button>
          </div>
          <ResourceTable
            label="Selected resources"
            rows={selected}
            checkedIds={checkedSelected}
            onCheckedChange={setCheckedSelected}
            typeHeader={hasSelectedRequisition ? 'Type' : 'Hours Type'}
            showMatch={!isRequisitionTab}
          />
        </fieldset>
      </div>
    </Dialog>
  )
}

function RequisitionInput({
  label,
  value,
  onChange,
  onActivate,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  onActivate?: () => void
}) {
  return (
    <span className="add-resources-dialog__name-search" onClick={onActivate}>
      <input
        type="text"
        aria-label={label}
        className="add-resources-dialog__name-input add-resources-dialog__criterion-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <Icon name="magnifying-glass" size="sm" className="add-resources-dialog__name-icon" />
    </span>
  )
}

function ResourceTable({
  label,
  rows,
  checkedIds,
  onCheckedChange,
  leadingRow,
  emptyMessage,
  variant = 'resource',
  typeHeader = 'Hours Type',
  showMatch = true,
}: {
  label: string
  rows: BulkResource[]
  checkedIds: string[]
  onCheckedChange: Dispatch<SetStateAction<string[]>>
  leadingRow?: ReactNode
  emptyMessage?: string
  variant?: 'resource' | 'requisition'
  typeHeader?: string
  showMatch?: boolean
}) {
  const isRequisition = variant === 'requisition'
  const hasMatchColumn = showMatch && !isRequisition
  const columnCount = hasMatchColumn ? 5 : 4
  const allChecked = rows.length > 0 && rows.every((row) => checkedIds.includes(row.id))
  const toggle = (id: string) =>
    onCheckedChange((ids) =>
      ids.includes(id) ? ids.filter((checked) => checked !== id) : [...ids, id],
    )

  return (
    <Table
      className="add-resources-dialog__table"
      headerVariant="gray"
      header={
        <thead>
          <tr>
            <th className="add-resources-dialog__check-col" scope="col">
              <input
                type="checkbox"
                aria-label={`Select all ${label.toLowerCase()}`}
                checked={allChecked}
                disabled={rows.length === 0}
                onChange={() => onCheckedChange(allChecked ? [] : rows.map((row) => row.id))}
              />
            </th>
            <th scope="col">{isRequisition ? 'ID' : typeHeader}</th>
            <th scope="col">ID Type</th>
            <th scope="col">Name</th>
            {hasMatchColumn ? <th scope="col">Match %</th> : null}
          </tr>
        </thead>
      }
      body={
        <tbody>
          {leadingRow}
          {rows.length === 0 && !leadingRow && emptyMessage ? (
            <tr className="add-resources-dialog__empty-row">
              <td colSpan={columnCount}>{emptyMessage}</td>
            </tr>
          ) : null}
          {rows.map((row) => {
            const isChecked = checkedIds.includes(row.id)
            return (
              <tr
                key={row.id}
                className={isChecked ? 'is-selected table-row--selected' : undefined}
                aria-selected={isChecked}
                onClick={() => toggle(row.id)}
              >
                <td className="add-resources-dialog__check-col">
                  <input
                    type="checkbox"
                    aria-label={`Select ${row.name}`}
                    checked={isChecked}
                    onClick={(event) => event.stopPropagation()}
                    onChange={() => toggle(row.id)}
                  />
                </td>
                <td>{isRequisition ? row.id.replace(/^req-/, '') : row.hoursType}</td>
                <td>{row.idType}</td>
                <td>{row.name}</td>
                {hasMatchColumn ? (
                  <td>{row.matchPct === undefined ? '' : `${row.matchPct}%`}</td>
                ) : null}
              </tr>
            )
          })}
        </tbody>
      }
    />
  )
}
