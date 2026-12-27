import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { ApiError, useResource, web } from './api'
import { Badge, Find, Heading, Modal, Pager, State, Table } from './Workspace'

type Category = { id: number; name: string }
type Product = Category & {
  selling_price: number
  barcode: string | null
  stock_quantity: number
  low_stock_threshold: number
  category_id: number
  category_name: string
  is_active: boolean
}
function isProduct(item: Category): item is Product {
  return 'selling_price' in item
}
type Edit = { item?: Category | Product; remove?: boolean }
type Products = { products: Product[]; pagination: { total: number; totalPages: number } }

export function Catalog({
  access,
  money,
  page,
}: {
  access: string
  money: (n: number) => string
  page: string
}) {
  const categories = page === 'Categories'
  const stock = page === 'Inventory'
  const noun = categories ? 'category' : 'product'
  const [current, set] = useState(1)
  const [search, find] = useState('')
  const [active, filter] = useState('true')
  const [category, choose] = useState('')
  const [edit, open] = useState<Edit>()
  const [lookup, showLookup] = useState(false)
  const [selected, select] = useState<number>()
  const [busy, pending] = useState(false)
  const [message, note] = useState('')
  const [error, fail] = useState('')
  const [barcodeError, setBarcodeError] = useState('')
  const query = new URLSearchParams({ page: String(current), limit: '20', search })
  if (active) query.set('is_active', active)
  if (category) query.set('category_id', category)
  const groups = useResource('categories', () =>
    web<{ categories: Category[] }>(access, 'user/categories'),
  )
  const list = useResource(categories ? '' : String(query), () =>
    web<Products>(access, 'user/products?' + query),
  )
  const groupRows = groups.data?.categories.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()),
  )
  const rows = categories ? groupRows?.slice((current - 1) * 20, current * 20) : list.data?.products
  const product = edit?.item as Product | undefined
  const remove = edit?.remove
  const action = remove
    ? categories
      ? 'Delete'
      : 'Archive'
    : stock
      ? 'Update stock'
      : edit?.item
        ? 'Edit'
        : 'Add'
  function close() {
    open(undefined)
    setBarcodeError('')
    fail('')
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!edit || busy) return
    const fields = new FormData(e.currentTarget)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    const body: Record<string, string | number | boolean> = {}
    if (!remove) {
      if (!stock) body.name = value('name')
      if (!categories) {
        body.stockQuantity = Number(value('quantity'))
        body.lowStockThreshold = Number(value('threshold'))
        if (!stock) {
          body.sellingPrice = Number(value('price'))
          body.barcode = value('barcode')
          if (value('category')) body.categoryId = Number(value('category'))
          if (product) body.isActive = fields.has('active')
        }
      }
    }
    pending(true)
    setBarcodeError('')
    fail('')
    note('')
    try {
      const path =
        'user/' + (categories ? 'categories' : 'products') + (edit.item ? '/' + edit.item.id : '')
      await web(access, path, remove ? 'DELETE' : edit.item ? 'PUT' : 'POST', remove ? undefined : body)
      note(remove ? (categories ? 'Category deleted.' : 'Product archived.') : 'Changes saved.')
      if (remove && rows?.length === 1 && current > 1) set(current - 1)
      close()
      if (categories) groups.reload()
      else list.reload()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && body.barcode) {
        setBarcodeError(err.message + ' Edit the existing product, use a different barcode, or leave it blank.')
      } else fail((err as Error).message)
    } finally {
      pending(false)
    }
  }
  return (
    <>
      <Heading
        title={page}
        sub={
          categories
            ? 'Organize products into categories.'
            : stock
              ? 'Review quantities and set low-stock alerts.'
              : 'Manage prices, barcodes and availability.'
        }
      >
        <div className="actions">
          {!categories && (
            <button className="btn" onClick={() => showLookup(true)}>
              Quick lookup
            </button>
          )}
          {!stock && (
            <button className="btn solid" onClick={() => open({})}>
              <Plus />
              Add {noun}
            </button>
          )}
        </div>
      </Heading>
      {message && (
        <p className="success" role="status">
          {message}
        </p>
      )}
      <section className="panel flush">
        <div className="row pad">
          <Find
            value={search}
            change={(s) => {
              find(s)
              set(1)
            }}
            placeholder={'Search ' + (categories ? 'categories' : 'name or barcode')}
          />
          {!categories && (
            <div className="actions">
              <select
                aria-label="Category"
                value={category}
                onChange={(e) => {
                  choose(e.target.value)
                  set(1)
                }}
              >
                <option value="">All categories</option>
                {groups.data?.categories.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Availability"
                value={active}
                onChange={(e) => {
                  filter(e.target.value)
                  set(1)
                }}
              >
                <option value="true">Active</option>
                <option value="false">Archived</option>
                <option value="">All products</option>
              </select>
            </div>
          )}
        </div>
        {!rows ? (
          <State {...(categories ? groups : list)} />
        ) : !rows.length ? (
          <State empty={'No matching ' + (categories ? 'categories' : 'products') + '.'} />
        ) : (
          <Table
            headers={
              categories
                ? ['Category', 'Actions']
                : ['Product', 'Category', 'Price', 'In stock', 'Low at', 'Status', 'Actions']
            }
          >
            {rows.map((item) => (
              <tr key={item.id}>
                <td>
                  {isProduct(item) ? (
                    <button className="link" onClick={() => select(item.id)}>
                      {item.name}
                    </button>
                  ) : (
                    <strong>{item.name}</strong>
                  )}
                  {isProduct(item) && <small>{item.barcode}</small>}
                </td>
                {isProduct(item) && (
                  <>
                    <td>{item.category_name}</td>
                    <td>{money(item.selling_price)}</td>
                    <td>{item.stock_quantity}</td>
                    <td>{item.low_stock_threshold}</td>
                    <td>
                      <Badge active={item.is_active && item.stock_quantity > item.low_stock_threshold}>
                        {!item.is_active
                          ? 'Archived'
                          : item.stock_quantity <= item.low_stock_threshold
                            ? 'Low stock'
                            : 'In stock'}
                      </Badge>
                    </td>
                  </>
                )}
                <td>
                  <div className="actions">
                    <button className="link" onClick={() => open({ item })}>
                      {stock ? 'Adjust' : 'Edit'}
                    </button>
                    {!stock && (!isProduct(item) || item.is_active) && (
                      <button className="danger" onClick={() => open({ item, remove: true })}>
                        {categories ? 'Delete' : 'Archive'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
        {categories && groupRows && (
          <Pager
            page={current}
            set={set}
            meta={{ total: groupRows.length, totalPages: Math.ceil(groupRows.length / 20) }}
          />
        )}
        {list.data && <Pager page={current} set={set} meta={list.data.pagination} />}
      </section>
      {(lookup || selected !== undefined) && (
        <Modal
          title={selected !== undefined ? 'Product details' : 'Quick lookup'}
          close={() => {
            showLookup(false)
            select(undefined)
          }}
        >
          {selected !== undefined ? (
            <ProductDetails
              id={selected}
              access={access}
              money={money}
              edit={(item) => {
                select(undefined)
                showLookup(false)
                open({ item })
              }}
              stock={stock}
            />
          ) : (
            <ProductLookup access={access} select={select} money={money} />
          )}
        </Modal>
      )}
      {edit && (
        <Modal title={action + (stock ? '' : ' ' + noun)} busy={busy} close={close}>
          <form onSubmit={submit}>
            {remove ? (
              <p>
                {action} “{edit.item?.name}”?{' '}
                {categories ? 'This action cannot be undone.' : 'This removes it from active products.'}
              </p>
            ) : (
              <fieldset disabled={busy}>
                {stock ? (
                  <h3>{product?.name}</h3>
                ) : (
                  <label>
                    Name
                    <input
                      className="control"
                      name="name"
                      required
                      pattern=".*\S.*"
                      defaultValue={edit.item?.name}
                    />
                  </label>
                )}
                {!categories && (
                  <>
                    {!stock && (
                      <>
                        <label>
                          Category
                          <select
                            className="control"
                            name="category"
                            defaultValue={product?.category_id || ''}
                          >
                            {!product && <option value="">Default category</option>}
                            {groups.data?.categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {groups.error && <State {...groups} />}
                        <div className="pair">
                          <label>
                            Barcode
                            <input
                              className="control"
                              name="barcode"
                              autoComplete="off"
                              placeholder="Optional"
                              maxLength={100}
                              aria-invalid={!!barcodeError}
                              aria-describedby={barcodeError ? 'barcode-error' : undefined}
                              onChange={() => setBarcodeError('')}
                              defaultValue={product?.barcode ?? ''}
                            />
                            {barcodeError && <span id="barcode-error" role="alert" className="block text-xs">{barcodeError}</span>}
                          </label>
                          <label>
                            Selling price
                            <input
                              className="control"
                              type="number"
                              name="price"
                              required
                              min="0"
                              step="any"
                              defaultValue={product?.selling_price}
                            />
                          </label>
                        </div>
                        {product && (
                          <label>
                            <input type="checkbox" name="active" defaultChecked={!!product.is_active} />{' '}
                            Available for sale
                          </label>
                        )}
                      </>
                    )}
                    <div className="pair">
                      <label>
                        Stock quantity
                        <input
                          name="quantity"
                          type="number"
                          min="0"
                          step="any"
                          className="control"
                          required
                          defaultValue={product?.stock_quantity ?? 0}
                        />
                      </label>
                      <label>
                        Low-stock threshold
                        <input
                          name="threshold"
                          type="number"
                          min="0"
                          step="any"
                          className="control"
                          required
                          defaultValue={product?.low_stock_threshold ?? 5}
                        />
                      </label>
                    </div>
                  </>
                )}
              </fieldset>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? 'Saving…' : remove ? action : 'Save changes'}
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}

type LookupProps = { access: string; money: (value: number) => string }

function ProductLookup({ access, select, money }: LookupProps & { select: (id: number) => void }) {
  const [term, search] = useState('')
  const result = useResource(term, () =>
    web<{ products: Product[] }>(access, 'user/products/search?q=' + encodeURIComponent(term)),
  )
  return (
    <>
      <Find value={term} change={search} placeholder="Search name or barcode" />
      {!term ? (
        <p className="mt-4">Press Enter to find up to 20 active products.</p>
      ) : !result.data ? (
        <State {...result} />
      ) : !result.data.products.length ? (
        <State empty="No active products found." />
      ) : (
        result.data.products.map((p) => (
          <button key={p.id} className="line w-full text-left" onClick={() => select(p.id)}>
            <span>
              {p.name}
              <small>{p.barcode || p.category_name}</small>
            </span>
            <strong>{money(p.selling_price)}</strong>
          </button>
        ))
      )}
    </>
  )
}

function ProductDetails({
  access,
  id,
  money,
  edit,
  stock,
}: LookupProps & { id: number; stock: boolean; edit: (item: Product) => void }) {
  const result = useResource(String(id), () => web<{ product: Product }>(access, 'user/products/' + id))
  const p = result.data?.product
  if (!p) return <State {...result} />
  return (
    <>
      <div className="row">
        <h2>{p.name}</h2>
        <Badge active={p.is_active}>{p.is_active ? 'Active' : 'Archived'}</Badge>
      </div>
      <div className="line">
        Category<strong>{p.category_name}</strong>
      </div>
      <div className="line">
        Barcode<strong>{p.barcode || '—'}</strong>
      </div>
      <div className="line">
        Selling price<strong>{money(p.selling_price)}</strong>
      </div>
      <div className="line">
        Stock quantity<strong>{p.stock_quantity}</strong>
      </div>
      <div className="line">
        Low-stock threshold<strong>{p.low_stock_threshold}</strong>
      </div>
      <button className="primary" onClick={() => edit(p)}>
        {stock ? 'Adjust stock' : 'Edit product'}
      </button>
    </>
  )
}
