from datetime import date, timedelta
#获取时间
def today_local() -> str:
    return date.today().isoformat()
#在今天的基础上偏移多少天
def day_shift(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()

def clamp(value: int, low: int, high: int) -> int:
    return max(low, min(high, int(value)))