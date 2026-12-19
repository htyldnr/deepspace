from pydantic import BaseModel

class BookSettings(BaseModel):
    book_id: str
    per_day: int = 10
    review_total: int = 30
    start_index: int = 0
    
    def to_dict(self) -> dict:
        return {
        "book_id": self.book_id,
        "per_day": self.per_day,
        "review_total": self.review_total,
        "start_index": self.start_index,
        }