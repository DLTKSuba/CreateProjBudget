import { useState } from 'react'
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
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [newResources, setNewResources] = useState<BulkResource[]>([])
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

  const isAdvancedSearch = source === ADVANCED_SEARCH_SOURCE
  const pool = PROJECT_WORKFORCE.filter((resource) => !existingResourceIds.includes(resource.id))
  /* The workforce is all employees, so only an Employee search turns them up. */
  const searchPool = isAdvancedSearch
    ? searchedTypes?.includes('employee')
      ? pool
      : []
    : pool
  const available = searchPool.filter((resource) => !selectedIds.includes(resource.id))
  const selected = [
    ...newResources,
    ...pool.filter((resource) => selectedIds.includes(resource.id)),
  ]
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
    setSelectedIds([])
    setNewResources([])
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

  const addSelected = () => {
    if (draft && draftComplete) {
      const resource: BulkResource = {
        id: `res-new-${draft.name.toLowerCase().replace(/[^a-z]+/g, '-')}-${Date.now()}`,
        hoursType: draft.hoursType,
        idType: draft.idType,
        name: draft.name,
      }
      setNewResources((resources) => [resource, ...resources])
      setDraft(null)
    }
    setSelectedIds((ids) => [...ids, ...checkedAvailable])
    setCheckedAvailable([])
  }

  const removeSelected = () => {
    setSelectedIds((ids) => ids.filter((id) => !checkedSelected.includes(id)))
    setNewResources((resources) =>
      resources.filter((resource) => !checkedSelected.includes(resource.id)),
    )
    setCheckedSelected([])
  }

  const confirm = () => {
    onAdd(selected)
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
        <fieldset className="add-resources-dialog__group">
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
                      onClick={() => setSearchTab(tab.id)}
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
                <p className="add-resources-dialog__search-note">
                  Create a requisition to request resources that aren't available yet.
                </p>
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
            leadingRow={draftRow}
            emptyMessage={isAdvancedSearch ? NO_RESULTS_MESSAGE : undefined}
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
          />
        </fieldset>
      </div>
    </Dialog>
  )
}

function ResourceTable({
  label,
  rows,
  checkedIds,
  onCheckedChange,
  leadingRow,
  emptyMessage,
}: {
  label: string
  rows: BulkResource[]
  checkedIds: string[]
  onCheckedChange: Dispatch<SetStateAction<string[]>>
  leadingRow?: ReactNode
  emptyMessage?: string
}) {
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
            <th scope="col">Hours Type</th>
            <th scope="col">ID Type</th>
            <th scope="col">Name</th>
            <th scope="col">Match %</th>
          </tr>
        </thead>
      }
      body={
        <tbody>
          {leadingRow}
          {rows.length === 0 && !leadingRow && emptyMessage ? (
            <tr className="add-resources-dialog__empty-row">
              <td colSpan={5}>{emptyMessage}</td>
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
                <td>{row.hoursType}</td>
                <td>{row.idType}</td>
                <td>{row.name}</td>
                <td>{row.matchPct === undefined ? '' : `${row.matchPct}%`}</td>
              </tr>
            )
          })}
        </tbody>
      }
    />
  )
}
