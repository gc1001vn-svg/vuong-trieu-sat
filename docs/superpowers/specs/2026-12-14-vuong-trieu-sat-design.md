# Bản Thiết Kế Game (V2): Vương Triều Sắt — Sa Bàn Chiến Thuật Offline

## 1. Mục tiêu & Bối cảnh (Intent & Why)
- **Mục tiêu:** Xây dựng một game chiến thuật theo lượt chơi 1 người offline trên iPhone để giải trí khi đi xe đường dài hoặc ngồi máy bay — chiều sâu chiến thuật cao (vừa điều quân, vừa xây dựng công trình phòng thủ/kinh tế trên sa bàn, quản lý Sĩ Khí và Ma Pháp), đồ họa **Sa Bàn Tượng 3D cao cấp**, dễ tạm dừng giữa chừng và nâng cấp dần không chán.
- **Người chơi:** Người dùng cá nhân chơi trên iPhone (cầm dọc 1–2 tay, bật Chế độ Máy Bay hoàn toàn).
- **Ngôn ngữ giao diện:** 100% tiếng Việt tự nhiên, ngắn gọn, dễ đọc trên màn hình điện thoại.
- **Công thức cốt lõi (*Advance Wars* × *Fire Emblem* × *Xây Dựng Sa Bàn & Ma Pháp*):**
  - **Kinh tế 2 tài nguyên:** Chiếm Làng/Thành lấy **Vàng** (mua quân & xây công trình) và chiếm **Mỏ Ma Tinh** lấy **Ma Tinh (Mana)** (tung Phép Chiến Trường & nâng cấp Pháo Đài).
  - **Xây dựng trực tiếp trên sa bàn:** Dựng Rào Chông, Tháp Canh tự bắn, Lò Rèn Dã Chiến, bắc Cầu Gỗ qua sông, nâng cấp Làng thành Thị Trấn Kiên Cố & Doanh Trại thành Pháo Đài.
  - **Sĩ Khí & Tiếp Tế:** Bao vây cô lập làm địch hoảng loạn suy yếu; giữ đội hình gần Tướng & Lò Rèn để đẩy Sĩ Khí tăng sức mạnh.
  - **Tiến trình nâng cấp từ từ:** Tướng lên cấp 1–10, quân thăng cấp ★/★★, giữ tối đa 3 lính tinh nhuệ (Đội Cận Vệ) sang màn sau, nâng cấp 5 nhánh Xưởng Rèn & Học Viện bằng Huy Hiệu.

## 2. Mục tiêu, Không làm & Chống mục tiêu (Goals, Non-Goals, Anti-Goals)
### Mục tiêu (Goals)
1. Chạy **100% offline trên iPhone** toàn màn hình (PWA Add to Home Screen) sau 1 lần mở link, kèm bản 1-file HTML dự phòng.
2. Tự lưu trạng thái sau **mỗi hành động** — khóa máy/đóng app giữa chuyến bay mở lại đánh tiếp y nguyên, kèm nút Xuất/Nhập mã sao lưu.
3. Đồ họa **Sa Bàn Tượng Chiến Thuật 3D (Isometric 2.5D Diorama)** sắc nét, giàu ánh sáng, bóng đổ, chất liệu gỗ chạm/đá/kim loại, mượt 60fps.
4. Chiều sâu chiến thuật đa lớp: địa hình + khắc chế binh chủng + xây dựng công trình + Sĩ Khí + Phép Chiến Trường — nhưng luôn minh bạch trước khi ra lệnh (Combat Preview + Tooltip gọn).
5. Chơi lâu không chán với **10 màn Chiến Dịch** mở khóa dần + **Đánh Tự Do (Skirmish)** sinh bản đồ đối xứng vô hạn.

### Không làm (Non-Goals)
- Không chơi mạng online / PvP / đăng nhập tài khoản / backend server / quảng cáo.
- Không dùng WebGL 3D thời gian thực nặng nóng máy tốn pin trên máy bay (thay bằng **Isometric 2.5D Canvas + Sprite tượng 3D pre-rendered** vừa đẹp như 3D vừa siêu nhẹ pin!).
- Không tải font/ảnh/nhạc từ CDN ngoài.

### Chống mục tiêu (Anti-Goals)
- Ô sa bàn quá nhỏ hoặc góc nhìn nghiêng gây bấm nhầm ô khi đi xe rung lắc (cần hit-testing hình thoi chuẩn xác + highlight ô chạm + xác nhận trước khi tấn công/xây/tung phép).
- Quá nhiều chữ/chỉ số làm rối màn hình dọc iPhone.
- AI bỏ qua công trình/Sĩ Khí/Ma Tinh khiến cơ chế Lớp 3 trở nên thừa thãi.

### 3. Ràng buộc kỹ thuật & Đóng gói (Constraints & Approach)
- **Dự án làm mới hoàn toàn (Greenfield):** Không có mã nguồn/save cũ V1 cần migrate; sử dụng `localStorage` schema `v1` ngay từ đầu kèm tính năng **Xuất/Nhập chuỗi sao lưu Base64**.
- **Phương án đã chọn (Phương án 1):** Offline-First PWA (`Vite + TypeScript + HTML5 Canvas 2D Isometric Engine + Service Worker`) với `base: './'` (đường dẫn tương đối hoàn toàn, chạy được ngay trên mọi HTTPS static host kể cả **GitHub Pages subpath** `https://<user>.github.io/vuong-trieu-sat/` để cài *Add to Home Screen* trên iPhone Safari).
- **Bản 1-file HTML dự phòng (`dist-single/vuong-trieu-sat-offline.html`):** Đóng gói inline toàn bộ JS/CSS/WebP sprites (khoảng 1.5–2.5 MB) dùng để chơi thử ngay trên máy tính hoặc lưu trữ dự phòng ngoại tuyến.
- **Nền tảng đích:** iOS Safari & Home Screen PWA (màn hình dọc 375–430pt làm chuẩn, tương thích iPad/Desktop).
- **Kích thước gói PWA (`dist/`):** Bộ sprite tượng 3D & địa hình pre-rendered nén WebP/PNG nhẹ (~1–2 MB tổng cộng, precache 100% trong Service Worker ở lần tải đầu, 0 request mạng khi offline).

---

## 4. Thiết kế Đồ họa: Phong Cách 3 — Sa Bàn Tượng Chiến Thuật 3D (War-Table Diorama)

![Concept đồ họa Phong cách 3 — Sa Bàn Tượng Chiến Thuật 3D](/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8e5ddbc5-b0be-4645-8fb0-7aa4e9741710/style_c_3d_miniature_diorama_1797260878417.jpg)

### 4.1. Thẩm mỹ chủ đạo (Art Direction)
- **Ý tưởng thị giác:** Toàn bộ trận đánh diễn ra trên một **mô hình sa bàn gỗ sồi chạm khắc đặt trên bàn chỉ huy** — có chiều dày nền đất đá nâng khối ở viền bản đồ, ánh sáng ấm áp chiếu xiên tạo bóng đổ mềm (ambient occlusion + drop shadow), mặt sông trong bóng có gợn nước và bọt nhẹ, các công trình & quân lính trông như **tượng chiến thuật 3D được sơn thủ công tỉ mỉ đặt trên đế tròn kim loại**.
- **Góc nhìn Isometric 2.5D nổi khối:**
  - Tọa độ lưới `(col, row)` ánh xạ sang lưới hình thoi Isometric (`tileW = 88px, tileH = 44px` ở zoom 1×, tự co giãn mượt theo kích thước iPhone).
  - **Độ cao địa hình trực quan (Visual Elevation):** Sông lõm nhẹ (`-4px`), Đồng bằng (`0px`), Đồi nâng bậc vách đá (`+10px`), Núi cao (`+18px`), Thành Chính uy nghiêm trên nền đá bậc thang (`+8px`) — vẽ theo thứ tự độ sâu `(col + row)` chuẩn xác nên không bao giờ bị lỗi chồng lớp!
- **Bảng màu & Ánh sáng:**
  - **Khung bàn gỗ & HUD:** Gỗ sồi chạm tối `#2c1f16`, khung đồng/đá phiến `#171d28`, viền vàng đồng đánh bóng `#d8ae58`, ngọc lam sapphire `#22d3ee` cho Ma Tinh, nút **Kết Thúc Lượt** tròn khắc nổi vàng kim.
  - **2 Phe tượng miniature:**
    - **Quân Hoàng Gia (Ta):** Giáp bạc sáng, áo choàng Xanh Hoàng Gia `#2563eb`, viền vàng, **đế tròn viền đồng xanh**.
    - **Đế Chế Sắt (Địch):** Giáp thép đen hun khói, điểm nhấn Đỏ Huyết `#c92a2a`, **đế tròn viền sắt đỏ**.
  - **Phản hồi trên đế tượng & sa bàn:**
    - Hào quang vàng xoay nhẹ dưới đế khi **Sĩ Khí cao (≥85)**; biểu tượng cờ gãy/ám xám khi **Hoảng loạn (<40)**.
    - Ô đi được phát sáng lam ngọc êm dịu; ô tầm đánh/phép sáng đỏ cam có tâm ngắm; đường cung năng lượng dẫn hướng tấn công.

### 4.2. Pipeline Sản Xuất Bộ Sprite Tượng 3D Pre-rendered (Asset Pipeline)
Áp dụng quy trình `create-game-assets` đảm bảo đồng bộ tuyệt đối về ánh sáng, tỷ lệ và góc nhìn Isometric:
1. **14 Sprite Tượng Binh Chủng (`160×160px`, nền trong suốt, đế tròn miniature):** 7 binh chủng × 2 phe Xanh/Đỏ (Tướng cưỡi chiến mã trắng, Kiếm Sĩ, Thương Binh, Cung Thủ, Kỵ Binh, Pháp Sư quyền trượng phát sáng, Xe Công Thành gỗ).
2. **18 Sprite Địa Hình & Công Trình 3D (`160×160px`):** Rừng thông nổi khối, Đồi đá, Núi tuyết/đá, Làng (3 phe), Thị Trấn Kiên Cố, Doanh Trại (3 phe), Pháo Đài Chiến Tranh, Thành Chính (3 phe), **Mỏ Ma Tinh phát sáng xanh**, **Rào Chông gỗ**, **Tháp Canh đá**, **Lò Rèn Dã Chiến có lò lửa**, **Tường Đá Triệu Hồi**.
3. **2 Chân dung Tướng 3D-style** (Tướng Hoàng Gia & Hoàng Đế Sắt) + **Icon App iOS** (`180×180`, `192×192`, `512×512`).
4. **Chuẩn hóa & Kiểm định tự động (Python + Pillow):** Tách nền alpha sạch không răng cưa, căn chuẩn tâm đế (anchor bottom-center), nén WebP chất lượng cao + xuất **Contact Sheet** kiểm tra đồng nhất trước khi nạp vào Canvas 2D.
5. **Hiệu ứng sống động trên Canvas 2D:** Mặt nước lấp lánh, tia nắng & hạt bụi vàng nhẹ (tắt được trong Cài đặt), đạn tên/đá công thành bay parabol có bóng dưới đất, thiên thạch rực lửa + sóng xung kích, đóng băng pha lê xanh khi tung Bão Tuyết, lửa bập bùng ở Lò Rèn, cờ phấp phới trên thành.

---

## 5. Thiết kế Gameplay Chiều Sâu (Lớp 3: Công Trình, 2 Tài Nguyên, Sĩ Khí & Ma Pháp)

### 5.1. Điều kiện Thắng / Thua & Quy tắc Sát thương Gián tiếp
- Mỗi phe luôn có **1 Tướng Chỉ Huy** và **1 Thành Chính**.
- **Thắng ngay:** Chiếm Thành Chính địch **HOẶC** hạ gục Tướng Chỉ Huy địch bằng đòn tấn công trực tiếp của đơn vị quân.
- **Thua ngay:** Mất Tướng Chỉ Huy phe ta **HOẶC** mất Thành Chính phe ta.
- **Sàn 1 HP cho Tướng trước sát thương gián tiếp *(Builder Call)*:** Sát thương tự động của **Tháp Canh, Pháo Đài**, cùng **Phép Mưa Thiên Thạch** và **Bão Tên Hoàng Gia** **không thể hạ gục Tướng Chỉ Huy** (chỉ giảm tối đa về `1 HP` — phải có đơn vị quân ra đòn kết liễu trực tiếp). Quân thường và công trình dã chiến vẫn bị tiêu diệt bình thường bởi sát thương gián tiếp.

### 5.2. Hệ thống 2 Tài Nguyên Chiến Lược
1. **Vàng (💰 Gold):** Dùng để **chiêu mộ quân** và **xây dựng / nâng cấp công trình**.
   - Nguồn thu mỗi lượt: Thành Chính `+150`, Làng `+100`, Thị Trấn Kiên Cố `+160`, Doanh Trại/Pháo Đài `+100`.
2. **Ma Tinh (💎 Mana):** Dùng để **tung Phép Chiến Trường** và **nâng cấp Pháo Đài Chiến Tranh**.
   - Nguồn thu mỗi lượt: Thành Chính `+10`, mỗi **Mỏ Ma Tinh (`crystal_shrine`)** chiếm được `+25` (tối đa tích trữ `150 Mana`).

### 5.3. Địa hình, Chiếm Cứ Điểm & Công trình trên Sa Bàn
- **Quy tắc Chiếm Cứ Điểm (Capture):** Đơn vị có `canCapture` (**Tướng, Kiếm Sĩ, Thương Binh**) giảm điểm chiếm CP bằng `unit.hp + captureBonus` (`+2` từ Xưởng Rèn nhánh 1 bậc 2). Rời ô hoặc bị hạ trước khi `CP ≤ 0` sẽ reset CP về mức gốc.
- **Di chuyển & Vùng kiểm soát (ZoC):** Đơn vị địch chỉ chặn ô chính nó đang đứng (không khóa ô kề cạnh) — việc chặn đường chiến thuật là vai trò riêng của **Rào Chông** và **Tường Đá Triệu Hồi**.

| Địa hình / Công trình | Move Cost (Bộ/Kỵ/Công thành) | Thủ (Def) | CP Gốc | Hiệu ứng & Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| Đồng Bằng (`plains`) | 1 / 1 / 1 | 0% | — | Xây được Rào Chông, Tháp Canh, Lò Rèn |
| Đường Đá (`road`) | 1 / 1 / 1 | 0% | — | Hành quân nhanh; dựng được Rào Chông |
| Rừng (`forest`) | 2 / 3 / Không | +20% | — | Phục kích bộ binh & cung thủ |
| Đồi (`hill`) | 2 / 2 / 3 | +25% | — | Cung Thủ/Pháp Sư `+15% ATK`; xây được Tháp Canh |
| Núi (`mountain`) | 3 (Bộ/Tướng/Cung) / Không / Không | +35% | — | Chặn Kỵ Binh & Công Thành |
| Sông (`river`) | Không qua | 0% | — | Có thể bắc **Cầu Gỗ** qua ô sông kề cạnh |
| Cầu (`bridge`) | 1 / 1 / 1 | -10% | — | Nút cổ chai chiến thuật; dựng được Rào Chông |
| Làng (`village`) | 1 / 1 / 1 | +20% | 20 | `+100 Vàng/lượt`, hồi `+2 HP`. Nâng được thành **Thị Trấn Kiên Cố** |
| Thị Trấn Kiên Cố (`fortified_village`) | 1 / 1 / 1 | +35% | 30 | `+160 Vàng/lượt`, hồi `+3 HP` |
| Mỏ Ma Tinh (`crystal_shrine`) | 1 / 1 / 1 | +15% | 20 | **`+25 Mana/lượt`** — mục tiêu tranh chấp nóng trên bản đồ! |
| Doanh Trại (`barracks`) | 1 / 1 / 1 | +25% | 20 | `+100 Vàng/lượt`, hồi `+2 HP`, chiêu mộ quân. Nâng được thành **Pháo Đài** |
| Pháo Đài Chiến Tranh (`war_fortress`) | 1 / 1 / 1 | +40% | 30 | Quân mới mua có `+40 XP & 85 Sĩ Khí`; tự bắn **`3 DMG` chuẩn tầm `1–2` ô** đầu lượt! |
| Thành Chính (`citadel`) | 1 / 1 / 1 | +35% | 30 | `+150 Vàng & +10 Mana/lượt`, hồi `+3 HP`, chiêu mộ quân. Mất là thua! |

### 5.4. Xây Dựng, Nâng Cấp & Quy Tắc Chiếm Ô Công Trình *(Builder Call)*
- Đơn vị có `canCapture` (**Tướng, Kiếm Sĩ, Thương Binh**) dùng hành động để **Xây** lên 1 ô kề cạnh phù hợp hoặc **Nâng cấp** công trình phe mình đang đứng lên.
- **Giới hạn & Tháo dỡ (Cap & Dismantle):** Tối đa **6 công trình dã chiến** (`barricade` + `watchtower` + `field_forge`) mỗi phe cùng lúc (`stone_wall` **không** tính vào giới hạn này). Người chơi có thể chạm vào công trình dã chiến phe mình đang trống để **Tháo dỡ (miễn phí, không hoàn vàng)** bất cứ lúc nào để nhường chỗ xây tiền tuyến mới!
- **Quy tắc chiếm ô & chọn mục tiêu (Occupancy & Targeting):**
  - **Tháp Canh, Lò Rèn, Tường Đá:** Đứng độc lập trên ô — **không đơn vị nào (ta hay địch) được đi qua hay đứng lên ô đó**; địch tấn công trực tiếp vào công trình.
  - **Rào Chông:** **Đồng minh được đi qua VÀ đứng lên ô Rào Chông** (nhận `+15% DEF`, lên `+25%` với Xưởng Rèn nhánh 1 bậc 3). **Địch không thể đi qua** khi chưa phá hủy. Nếu có quân ta đứng trên Rào Chông, đòn đánh của địch sẽ đánh vào **quân ta trước** (quân ta hưởng giáp Rào Chông); đánh vào Rào Chông trống sẽ trừ HP Rào Chông. Riêng *Mưa Thiên Thạch* gây sát thương lên cả hai.

| Công trình / Nâng cấp | Chi phí | HP / DEF | Quy tắc & Tác dụng chiến thuật |
| :--- | :--- | :--- | :--- |
| **Rào Chông (`barricade`)** | 80 Vàng | 12 HP / 2 DEF | Xây trên Đồng Bằng/Đường/Cầu trống. Chặn hoàn toàn địch; đồng minh đứng lên được `+15% DEF`. |
| **Tháp Canh (`watchtower`)** | 160 Vàng | 14 HP / 2 DEF | Xây trên Đồng Bằng/Đồi trống. Đầu lượt phe mình tự bắn **`3 DMG` sát thương chuẩn (tầm `2–3` ô, không bắn tầm 1)** vào địch yếu máu/gần nhất; phản đòn `2 DMG` chuẩn nếu bị đánh tầm `2–3`. |
| **Lò Rèn Dã Chiến (`field_forge`)** | 200 Vàng | 12 HP / 2 DEF | Xây trên Đồng Bằng/Đồi trống. Hào quang bán kính 2 ô: đồng minh nhận **`+15% ATK, +15% DEF`**, đầu lượt hồi `+1 HP & +10 Sĩ Khí` cho đồng minh kề cạnh. |
| **Cầu Gỗ (`wood_bridge`)** | 120 Vàng | Vĩnh viễn | Biến 1 ô Sông kề cạnh thành Cầu (cả 2 phe qua được — đánh đổi chiến thuật!). |
| **Thị Trấn Kiên Cố** | 180 Vàng | 30 CP | Nâng từ Làng phe mình đang đứng: `+160 Vàng/lượt`, `+35% DEF`, hồi `+3 HP`. |
| **Pháo Đài Chiến Tranh** | 240 Vàng + 30 Mana | 30 CP | Nâng từ Doanh Trại phe mình: quân mua có `+40 XP & 85 Sĩ Khí`, tự bắn `3 DMG` chuẩn tầm `1–2` ô đầu lượt. |

### 5.5. Hệ thống Sĩ Khí & Bao Vây Tiếp Tế (Morale & Supply)
Mỗi đơn vị có chỉ số **Sĩ Khí (`0–100`, khởi đầu `70`)**:
- **Hào Khí Cao (`85–100`):** `+15% ATK`, `+10% DEF` (hào quang vàng dưới đế tượng).
- **Ổn Định (`40–84`):** Chỉ số chuẩn.
- **Hoảng Loạn (`0–39`):** `-20% ATK`, `-15% DEF` (biểu tượng cờ rũ).
- **Biến động Sĩ Khí:**
  - Đầu lượt đứng trong bán kính 2 ô quanh **Tướng** hoặc kề **Lò Rèn / công trình phe mình**: `+10 Sĩ Khí`.
  - Hạ gục địch hoặc chiếm công trình: `+15 Sĩ Khí` cho bản thân, `+8` cho đồng minh kề cạnh; kẻ địch kề cạnh bị **`-12 Sĩ Khí`**.
  - **Bao vây (Encircled):** Đầu lượt có ≥2 địch kề cạnh mà không có đồng minh nào kề bên → **`-15 Sĩ Khí`**.
  - **Cắt tiếp tế (Out of Supply):** Cách mọi công trình phe mình >5 ô Manhattan (và không gần Tướng/Lò Rèn) → **`-6 Sĩ Khí/lượt`**.

### 5.6. Hệ thống 5 Phép Chiến Trường (Battlefield Spells — Dùng Ma Tinh 💎)
Tối đa 1 phép/lượt trong lượt phe mình (mở khóa dần theo Chiến Dịch; mở sẵn cả 5 trong Skirmish):
1. **Cường Hóa Chiến Ý (`40 Mana` — Màn 1):** Hình chữ thập 5 ô: đồng minh nhận `+25% ATK` lượt này & `+20 Sĩ Khí`.
2. **Tường Đá Triệu Hồi (`50 Mana` — Màn 2):** Dựng khối đá ma pháp (`12 HP / 3 DEF`, tự tan sau 3 lượt) lên 1 ô **trống** thuộc `plains / road / forest / hill / bridge` (không đặt lên Sông, Núi hay công trình chiếm được).
3. **Mưa Thiên Thạch (`70 Mana` — Màn 4):** Giáng `4 DMG` chuẩn lên mọi quân địch & công trình dã chiến địch trong vùng `3×3` (Tướng địch giữ tối thiểu `1 HP`).
4. **Bão Tuyết Đóng Băng (`65 Mana` — Màn 6):** Vùng `3×3` quân địch bị `-2 Move` (tối thiểu 1) lượt tới và `-20 Sĩ Khí`.
5. **Kèn Hiệu Hồi Sinh (`85 Mana` — Màn 8):** Hồi `+4 HP` và `+30 Sĩ Khí` cho toàn bộ đồng minh trong vùng `3×3` quanh Tướng.

### 5.7. Hệ thống 7 Binh Chủng, Công Thức Chiến Đấu & Nâng Cấp Từ Từ
| Binh chủng | Giá (Vàng) | HP | ATK | DEF | Move | Tầm đánh | Chiếm & Xây? | Vai trò & Mở khóa (Chiến Dịch) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tướng Chỉ Huy** (`commander`) | Không mua (1/phe) | 12 | 7 | 4 | 4 | 1 | Có | Hào quang `+10% ATK` kề cạnh (4 hướng), có Kỹ Năng Nộ. |
| **Kiếm Sĩ** (`swordsman`) | 150 | 10 | 5 | 3 | 3 | 1 | Có | Tuyến đầu & công binh rẻ. **Khắc Thương Binh (`×1.35`)**. Màn 1. |
| **Thương Binh** (`spearman`) | 200 | 10 | 5 | 3 | 3 | 1 | Có | Giữ cầu/chốt, công binh. **Khắc Kỵ Binh (`×1.45`)**. Màn 2. |
| **Cung Thủ** (`archer`) | 250 | 10 | 5 | 1 | 3 | 2–3 | Không | Bắn xa (`×1.15` vs Bộ/Pháp Sư), không đánh/phản tầm 1. Mạnh trên Đồi. Màn 1. |
| **Kỵ Binh** (`cavalry`) | 350 | 10 | 7 | 3 | 5 | 1 | Không | Cơ động đánh hậu tuyến (`×1.30` vs Cung/Pháp/Công thành, `×1.20` vs Kiếm). Sợ Thương (`×0.70`) & Rào Chông. Màn 2. |
| **Pháp Sư** (`mage`) | 400 | 10 | 7 | 1 | 3 | 1–2 | Không | **Xuyên 50% DEF & 50% thủ địa hình**, trị Tướng/Kỵ/quân thủ thành. Màn 3. |
| **Xe Công Thành** (`catapult`) | 500 | 10 | 9 | 2 | 2 | 2–4 | Không | **Không vừa di chuyển vừa bắn**, không phản đòn; **`×1.50` sát thương lên Công trình dã chiến**. Màn 4. |

- **Công thức chiến đấu (100% Deterministic):**
  - `hpFactor = 0.5 + 0.5 * (attacker.hp / attacker.maxHp)`
  - Khắc chế ngược: Thương → Kiếm `×0.80`; Kỵ → Thương `×0.70`; mặc định `×1.00`.
  - Bonus tình huống: Hào quang Tướng kề cạnh `+10%` (lên `+15%`), Đồi cho Cung/Pháp `+15%` (lên `+25%`), Flanking (≥1 đồng minh khác kề mục tiêu) `+10%`, Veterancy ★ `+12% ATK/+10% DEF` / ★★ `+25% ATK/+20% DEF`, Lò Rèn bán kính 2 `+15% ATK/+15% DEF`, Sĩ Khí (`≥85`: `+15% ATK/+10% DEF`; `<40`: `-20% ATK/-15% DEF`), Phép Cường Hóa `+25% ATK`.
  - `rawAtk = attacker.atk * hpFactor * matchupMult * situationalMult`
  - `effDef = (target.def * (isMage ? 0.5 : 1)) * 0.08 + (terrainDef * (isMage ? 0.5 : 1)) + extraDef`
  - `damage = max(1, round(rawAtk * (1 - clamp(effDef, -0.15, 0.70))))`
  - **Phản đòn:** Mục tiêu sống (`hp > 0`) và khoảng cách trong tầm đánh của mục tiêu (Xe Công Thành không phản đòn; Cung Thủ không phản tầm 1) → phản công **75% sát thương** theo HP còn lại.
- **Kỹ Năng Nộ của Tướng (`0–100`; `+15`/lượt, `+10`/đánh, `+15`/hạ địch):**
  - Cấp 1 — *Hiệu Lệnh Xung Phong* (**60 Nộ**): Đồng minh bán kính 2 nhận `+20% ATK & +1 Move` lượt này.
  - Cấp 3 — *Chỉnh Đốn Hàng Ngũ* (**70 Nộ**): Hồi `+3 HP & +15 Sĩ Khí` cho Tướng và đồng minh bán kính 2.
  - Cấp 6 — *Bão Tên Hoàng Gia* (**90 Nộ**): `3 DMG` chuẩn lên vùng `3×3` (tầm chọn 5 ô quanh Tướng; Tướng địch tối thiểu `1 HP`).
- **Tiến trình Nâng Cấp Từ Từ & Kinh tế Huy Hiệu *(Builder Call)*:**
  - **Veterancy trong trận:** Tấn công `+20 XP`, Phản đòn `+15 XP`, Chiếm/Xây `+30 XP`, Hạ địch `+45 XP`; `100 XP` → ★ (`+2 HP`), `250 XP` → ★★ (`+3 HP`).
  - **Đội Cận Vệ:** Tự động chọn tối đa **3 đơn vị thường sống sót có XP cao nhất** khi vượt **màn Chiến Dịch mới nhất** (thay vào slot khởi đầu cạnh Thành Chính màn sau; không mất khi thua/retry; không ghi đè khi đánh lại màn cũ; nếu 1 Cận Vệ tử trận trong trận thắng màn mới, slot đó nhường cho người sống sót có XP cao tiếp theo).
  - **Kinh tế Huy Hiệu & XP Tướng:**
    - Thắng Chiến Dịch lần đầu: `50–110 Huy Hiệu` (`+20` thắng nhanh trong số lượt mục tiêu, `+20` mất ≤2 quân).
    - Đánh lại màn cũ: `30–60 Huy Hiệu`. Skirmish thắng: `35 / 55 / 80 Huy Hiệu` (Dễ / Vừa / Khó). Thua trận (≥3 lượt): vẫn nhận `20 Huy Hiệu` để luôn nâng cấp dần.
    - XP Tướng vĩnh viễn: `+50 XP`/thắng (`+20 XP`/thua ≥3 lượt) + `50%` XP Tướng kiếm trong trận; mốc cấp 2→10: `100 / 220 / 360 / 520 / 700 / 900 / 1120 / 1360 / 1620`.
  - **Xưởng Rèn & Học Viện (5 nhánh × 3 cấp; giá 30 / 70 / 130 Huy Hiệu):**
    1. *Bộ Binh & Công Binh:* +1 Max HP (Kiếm/Thương) → +2 tốc độ Chiếm & giảm 20% giá xây Rào/Tháp/Lò → +10% DEF trên Rừng/Làng/Rào Chông.
    2. *Kỵ Binh Thiết Giáp:* +1 ATK Kỵ Binh → Chi phí Rừng giảm 3→2 → +1 Max HP & gây `-10 Sĩ Khí` khi tấn công.
    3. *Xạ Thủ & Công Thành:* +1 ATK (Cung/Pháp Sư) → Bonus Đồi +15%→+25% → +1 Max HP (Cung/Pháp Sư/Xe Công Thành) & +20% phá công trình.
    4. *Kinh Tế & Pháo Đài:* +100 Vàng khởi đầu → +20 Vàng/lượt mỗi Làng → Giảm 15% giá chiêu mộ & +4 HP cho Tháp Canh/Lò Rèn.
    5. *Học Viện Ma Pháp & Sĩ Khí:* +15 Mana khởi đầu & +5 Mana/lượt từ Mỏ → Quân mới khởi đầu 80 Sĩ Khí & giảm 10 Mana mọi Phép → Tốc độ tích Nộ Tướng +25% & Hào quang Tướng +15% ATK.

### 5.8. 10 Màn Chiến Dịch, Lộ trình AI Lớp 3 & Skirmish
- **10 Màn Chiến Dịch** (AI mở khóa xây dựng & Ma Pháp đồng bộ theo từng màn để độ khó tăng tiến tự nhiên):
  1. *Biên Ải Bình Minh* (`8×8`): Làm quen chiếm Làng, Mỏ Ma Tinh, xây Rào Chông & Phép Cường Hóa. (AI: Rào Chông + Cường Hóa)
  2. *Cầu Đá Sông Bạc* (`9×9`): Mở Thương Binh, Kỵ Binh, Tháp Canh & Tường Đá. (AI: +Tháp Canh, Tường Đá)
  3. *Rừng Sương Mù* (`9×10`): Mở Pháp Sư & Lò Rèn Dã Chiến. (AI: +Lò Rèn)
  4. *Hẻm Núi Pháo Đài* (`10×10`): Mở Xe Công Thành & Mưa Thiên Thạch. (AI: +Thiên Thạch, nâng Thị Trấn)
  5. *Thung Lũng Ma Tinh* (`10×10`): Tranh 3 Mỏ Ma Tinh & nâng Pháo Đài Chiến Tranh.
  6. *Đèo Tuyết Đỏ* (`10×11`): Mở Bão Tuyết Đóng Băng; cản đại quân Kỵ Binh. (AI: +Bão Tuyết)
  7. *Bến Cảng Chia Cắt* (`11×11`): Bắc Cầu Gỗ đánh úp sườn qua sông.
  8. *Vòng Vây Hắc Tháp* (`11×11`): Mở Kèn Hiệu Hồi Sinh; thủ thành bằng Tháp Canh & Rào Chông. (AI: full Phép)
  9. *Cửa Ngõ Kinh Đô* (`12×11`): Công phá Thị Trấn Kiên Cố & Pháo Đài địch.
  10. *Ngai Vàng Sắt* (`12×12`): Quyết chiến Hoàng Đế Sắt (Boss Commander cấp cao + Pháo Đài + full Ma Pháp).
- **Skirmish đối xứng 180°:** Chọn Cỡ (`8×8`, `10×10`, `12×12`), Địa hình (`Thảo Nguyên`, `Đèo Núi`, `Sông Cầu`, `Hỗn Hợp`), Độ khó (`Dễ` AI 0% nâng cấp / `Vừa` AI 50% nâng cấp / `Khó` AI 100% nâng cấp + dùng đầy đủ xây dựng & Ma Pháp).

### 5.9. Kiến trúc Utility AI (Hiểu đầy đủ Lớp 3 — chạy <180ms/lượt)
1. **Pha Ma Pháp:** Tung Thiên Thạch/Bão Tuyết khi gom ≥2 mục tiêu giá trị (hoặc phá cụm Tháp Canh/Lò Rèn), hoặc Cường Hóa/Hồi Sinh khi giao tranh lớn.
2. **Pha Kinh Tế & Chiêu Mộ:** Mua quân khắc chế đội hình ta; nâng cấp Làng/Doanh Trại khi dư Vàng và an toàn.
3. **Pha Xây Dựng & Chiến Đấu:** Ưu tiên chiếm Mỏ Ma Tinh/Làng/Thành; dựng Tháp Canh/Rào Chông tại nút cổ chai/quanh Thành Chính; dựng Lò Rèn gần mặt trận; dùng Xe Công Thành/Pháp Sư phá công trình ta; giữ Sĩ Khí quanh Tướng AI và rút Tướng về hồi máu khi HP < 50%.

## 6. Giao diện iPhone & Trải Nghiệm Chạm (Portrait War-Table HUD)
- **Top HUD gọn (Safe Area Top):** Chân dung Tướng nhỏ + Lượt | `💰 Vàng (+thu)` | `💎 Mana (+thu)` | Nút `⚡ Tốc độ AI` | Nút `☰ Menu / Bảng Khắc Chế`.
- **Trung tâm (Sa bàn Isometric 2.5D):** Kéo 1 ngón trượt sa bàn, 2 ngón zoom mượt (kèm nút `+`/`-`/`🎯`/`↩ Hoàn tác`), tap 1 chạm nhận diện chính xác ô hình thoi.
- **Bottom Action Dock (Safe Area Bottom):**
  - Khi chưa chọn quân: Hiện thông tin nhanh ô đang chọn + 2 nút lớn: **🔮 Phép Chiến Trường** (hiện số Mana) và **⚔️ Kết Thúc Lượt** (nút vàng tròn khắc nổi như ảnh Phong cách 3!).
  - Khi chọn quân ta: Hiện thẻ quân (HP, ATK/DEF, thanh **Sĩ Khí**, sao ★/★★) + dãy nút to rõ: **Tấn Công**, **Chiếm**, **🏗️ Xây Dựng** (mở khay chọn Rào/Tháp/Lò/Cầu/Nâng cấp kèm giá), **🔥 Kỹ Năng** (nếu là Tướng), **Chờ**.
  - Khi chạm địch: Hiện thẻ **Dự Báo Đối Đầu (Combat Preview)** kèm thay đổi HP & Sĩ Khí + nút xác nhận tấn công.

## 7. Kiến trúc Code & Kiểm thử (Builder Scope)
- **Thư mục dự án:** `/home/antigravity/vuong-trieu-sat`
- **Stack:** Vite + TypeScript + Vanilla DOM UI + HTML5 Canvas 2D Isometric Engine + Vitest.
- **Tách module rõ ràng:**
  - `src/engine/` — Pure TypeScript: terrain, units, structures (`barricade`/`watchtower`/`field_forge`/`stone_wall`), morale/supply, 5 spells, combat math, A* pathfinding, campaign (10 maps), symmetric skirmish generator, Utility AI (100% unit-testable không cần DOM).
  - `src/render/` — Isometric 2.5D projection & diamond hit-testing, depth-sorted tile/elevation/building/unit renderer, pre-rendered 3D miniature sprite atlas loader, carved wooden war-table slab, water shimmer, projectile arcs, meteor/frost/fire VFX.
  - `src/audio/` — Web Audio procedural SFX (sword, bow, hoof, construction hammer, magic chime, meteor boom, horn).
  - `src/storage/` — Versioned `localStorage` (`v2`) auto-save after every action + Base64 export/import.
  - `src/ui/` — Portrait iPhone HUD, Build/Upgrade drawer, Spell drawer, Combat Preview, Campaign/Skirmish screens, Armory Upgrade hall, Quick Reference modal.
  - `public/` — Pre-rendered WebP/PNG sprites (`assets/sprites/`), `manifest.webmanifest`, `sw.js`, iOS app icons.
- **Đầu ra build:** `dist/` (PWA đầy đủ) + `dist-single/vuong-trieu-sat-offline.html` (bản 1-file HTML dự phòng).
- **Kiểm thử bắt buộc:** Unit tests (Vitest) cho toàn bộ cơ chế Lớp 3 (xây/phá công trình, Tháp Canh tự bắn, Cầu Gỗ, Sĩ Khí & bao vây, 5 Phép Chiến Trường, 2 tài nguyên, combat, AI 20-turn simulation, save/load) + kiểm định Contact Sheet bộ sprite 3D + test chạy thật trên trình duyệt ở độ phân giải iPhone (`390×844`) xác nhận đồ họa, chạm ô Isometric chính xác và reload vẫn giữ trận đang đánh!
