interface MoneyInputProps {
  id?: string;
  // 숫자 문자열 (콤마 없음). 빈 문자열이면 미입력
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}

// 원 단위 금액 입력: 천 단위 콤마 표시, 숫자만 받음
export default function MoneyInput({
  id,
  value,
  onChange,
  placeholder = '0',
  disabled,
  required
}: MoneyInputProps) {
  return (
    <div className="amount-input">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={value ? Number(value).toLocaleString('ko-KR') : ''}
        disabled={disabled}
        required={required}
        onChange={e => {
          const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 13);
          onChange(digits.replace(/^0+(?=\d)/, ''));
        }}
      />
      <span className="amount-input-suffix">원</span>
    </div>
  );
}
