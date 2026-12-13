import {
  hasEmbeddedPassage,
  isIncompleteStem,
  selectPracticeSet,
} from './passage-practice';

const PASSAGE =
  'VĂN BẢN C - LẬP LUẬN (Câu 71-85) ' +
  'Trong mọi trường hợp số, sự chú ý trở thành một nguồn lực cạnh tranh. '.repeat(12);

describe('passage-practice', () => {
  it('keeps a stem that already includes the passage', () => {
    const content = `${PASSAGE}\nTheo lập luận của văn bản, kết luận nào phù hợp nhất?`;
    expect(hasEmbeddedPassage(content)).toBe(true);
    expect(isIncompleteStem(content)).toBe(false);
  });

  it('flags a follow-up that refers to a missing text', () => {
    expect(isIncompleteStem('Tác giả thể hiện quan điểm nào trong bài viết?')).toBe(true);
  });

  it('keeps standalone language items', () => {
    expect(isIncompleteStem('Chọn cách hoàn chỉnh câu sau để bảo đảm cấu trúc song hành.')).toBe(false);
  });

  it('drops incomplete stems from a short practice set', () => {
    const rows = [
      { id: 'a', content: 'Chọn từ thích hợp để điền vào câu: “Kế hoạch rất ___.”' },
      { id: 'b', content: 'Tác giả thể hiện quan điểm nào trong bài viết?' },
      { id: 'c', content: 'Nghĩa của từ “khả thi” trong câu sau là gì?' },
    ];
    expect(selectPracticeSet(rows, ['b', 'a', 'c'], 2)).toEqual(['a', 'c']);
  });

  it('fills from the rest of the bank when ranking only has incomplete stems', () => {
    const rows = [
      { id: 'orphan', content: 'Tác giả thể hiện quan điểm nào trong bài viết?' },
      { id: 'ok', content: '1 + 1 bằng mấy?' },
    ];
    expect(selectPracticeSet(rows, ['orphan'], 1)).toEqual(['ok']);
  });

  it('keeps a passage group together when one member is picked', () => {
    const rows = [
      { id: 'p1', content: `${PASSAGE}\nCâu 1: Ý chính của đoạn 1?` },
      { id: 'p2', content: `${PASSAGE}\nCâu 2: Theo lập luận của văn bản, kết luận nào phù hợp nhất?` },
      { id: 'x', content: '1 + 1 bằng mấy?' },
    ];
    expect(selectPracticeSet(rows, ['p2', 'x'], 3)).toEqual(['p2', 'p1', 'x']);
  });

  it('does not drop incomplete stems from a full-length exam', () => {
    const rows = [{ id: 'b', content: 'Tác giả thể hiện quan điểm nào trong bài viết?' }];
    expect(selectPracticeSet(rows, ['b'], 30)).toEqual(['b']);
  });
});
