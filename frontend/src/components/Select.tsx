import styles from './Select.module.css'

interface SelectProps<T extends string | number> {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  'aria-label': string
}

export function Select<T extends string | number>({ value, options, onChange, ...rest }: SelectProps<T>) {
  const current = options.find((o) => o.value === value)
  return (
    <span className={styles.select}>
      <span className={styles.sizer} aria-hidden>
        {current?.label}
      </span>
      <select
        {...rest}
        value={String(value)}
        onChange={(e) => {
          const option = options.find((o) => String(o.value) === e.target.value)
          if (option) onChange(option.value)
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  )
}
