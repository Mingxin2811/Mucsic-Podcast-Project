import { execFile } from 'node:child_process';
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readDatabaseUrl } from '../src/config/env.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';
import { normalizeSearchText } from '../src/shared/search.js';

const execFileAsync = promisify(execFile);

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(THIS_DIR, '..');
const REPO_ROOT = path.resolve(BACKEND_ROOT, '..');
const SEED_AUDIO_DIR = path.join(REPO_ROOT, 'database', 'seed_media', 'audio');
const SEED_LYRICS_DIR = path.join(REPO_ROOT, 'database', 'seed_media', 'lyrics');
const MEDIA_ROOT = process.env.MEDIA_ROOT
  ? path.resolve(process.env.MEDIA_ROOT)
  : path.join(BACKEND_ROOT, 'uploads');
const UPLOAD_AUDIO_DIR = path.join(MEDIA_ROOT, 'audio');
const UPLOAD_IMAGES_DIR = path.join(MEDIA_ROOT, 'images');
const FFMPEG_PATH = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE_PATH = process.env.FFPROBE_PATH || 'ffprobe';

const MAX_LYRICS_CODE_POINTS = 20000;
const HTML_TAG_PATTERN = /<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*)?\/?>/;

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Soundwave@2026';
const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days) {
  return new Date(Date.now() - days * DAY_MS);
}

const DEMO_USERS = [
  {
    key: 'admin',
    username: 'Admin Quản Trị',
    email: 'admin@soundwave.vn',
    role: 'admin',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 35,
    verifiedDaysAgo: 35,
    deletedDaysAgo: null,
  },
  {
    key: 'musicCreator',
    username: 'Soundwave Music Studio',
    email: 'music.creator@soundwave.vn',
    role: 'creator',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 30,
    verifiedDaysAgo: 30,
    deletedDaysAgo: null,
  },
  {
    key: 'podcastCreator',
    username: 'Soundwave Podcast Studio',
    email: 'podcast.creator@soundwave.vn',
    role: 'creator',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 28,
    verifiedDaysAgo: 28,
    deletedDaysAgo: null,
  },
  {
    key: 'pendingCreator',
    username: 'Hoàng Thái Vũ',
    email: 'pending.creator@soundwave.vn',
    role: 'listener',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 6,
    verifiedDaysAgo: 6,
    deletedDaysAgo: null,
  },
  {
    key: 'rejectedCreator',
    username: 'Kênh Thử Nghiệm',
    email: 'rejected.creator@soundwave.vn',
    role: 'listener',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 9,
    verifiedDaysAgo: 9,
    deletedDaysAgo: null,
  },
  {
    key: 'listener1',
    username: 'Nguyễn Minh Tâm',
    email: 'tam.nguyen@soundwave.vn',
    role: 'listener',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 18,
    verifiedDaysAgo: 18,
    deletedDaysAgo: null,
  },
  {
    key: 'listener2',
    username: 'Nguyễn Văn Quyến',
    email: 'quyen.nguyen@soundwave.vn',
    role: 'listener',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 14,
    verifiedDaysAgo: 14,
    deletedDaysAgo: null,
  },
  {
    key: 'bannedListener',
    username: 'Tài Khoản Vi Phạm',
    email: 'banned@soundwave.vn',
    role: 'listener',
    avatarUrl: '/uploads/images/default-avatar.png',
    createdDaysAgo: 16,
    verifiedDaysAgo: 16,
    deletedDaysAgo: 1,
  },
];

const DEMO_CREATOR_APPLICATIONS = [
  {
    userKey: 'musicCreator',
    submittedChannelName: 'Soundwave Music Hub',
    submittedBio: 'Kênh tổng hợp âm nhạc Việt Nam chọn lọc từ V-Pop, Ballad, Indie đến Rap/Hip-Hop.',
    activityField: 'Âm nhạc',
    status: 'approved',
    submittedDaysAgo: 29,
    reviewedDaysAgo: 28,
    rejectionReason: null,
    channelName: 'Soundwave Music Hub',
    channelBio: 'Kênh tổng hợp âm nhạc Việt Nam chọn lọc từ V-Pop, Ballad, Indie đến Rap/Hip-Hop.',
  },
  {
    userKey: 'podcastCreator',
    submittedChannelName: 'Soundwave Podcast Hub',
    submittedBio: 'Kênh podcast tiếng Việt về talkshow đời sống, công nghệ khởi nghiệp và kể chuyện đêm khuya.',
    activityField: 'Podcast & Radio',
    status: 'approved',
    submittedDaysAgo: 27,
    reviewedDaysAgo: 26,
    rejectionReason: null,
    channelName: 'Soundwave Podcast Hub',
    channelBio: 'Kênh podcast tiếng Việt về talkshow đời sống, công nghệ khởi nghiệp và kể chuyện đêm khuya.',
  },
  {
    userKey: 'pendingCreator',
    submittedChannelName: 'Hoàng Tử Indie',
    submittedBio: 'Nghệ sĩ độc lập chia sẻ những bản thu acoustic mộc mạc và tâm sự cùng người nghe.',
    activityField: 'Indie / Acoustic',
    status: 'pending',
    submittedDaysAgo: 2,
    reviewedDaysAgo: null,
    rejectionReason: null,
    channelName: null,
    channelBio: null,
  },
  {
    userKey: 'rejectedCreator',
    submittedChannelName: 'Kênh Nội Dung Mẫu',
    submittedBio: 'Hồ sơ mẫu minh họa trạng thái bị từ chối để kiểm thử quy trình duyệt Creator.',
    activityField: 'Tổng hợp',
    status: 'rejected',
    submittedDaysAgo: 7,
    reviewedDaysAgo: 5,
    rejectionReason: 'Thông tin mô tả kênh và định hướng nội dung chưa rõ ràng, vui lòng bổ sung trước khi gửi lại.',
    channelName: null,
    channelBio: null,
  },
];

const DEMO_GENRES = [
  {
    name: 'V-Pop',
    slug: 'v-pop',
    description: 'Nhạc Pop thịnh hành Việt Nam với giai điệu trẻ trung, hiện đại và sôi động.',
  },
  {
    name: 'Pop Ballad',
    slug: 'pop-ballad',
    description: 'Những bản tình ca nhẹ nhàng, da diết và giàu chất tự sự.',
  },
  {
    name: 'Indie / Acoustic',
    slug: 'indie-acoustic',
    description: 'Âm nhạc mộc mạc, tự do và giàu cảm xúc của các nghệ sĩ độc lập.',
  },
  {
    name: 'Rap / Hip-Hop',
    slug: 'rap-hip-hop',
    description: 'Tiết tấu nhịp nhàng, ca từ giàu chất thơ và đậm cá tính nghệ thuật.',
  },
  {
    name: 'Talkshow & Tâm Sự',
    slug: 'talkshow-tam-su',
    description: 'Các cuộc đối thoại chân thành, góc nhìn sâu sắc về cuộc sống và trải nghiệm cá nhân.',
  },
  {
    name: 'Công Nghệ & Khởi Nghiệp',
    slug: 'cong-nghe-khoi-nghiep',
    description: 'Xu hướng công nghệ, AI, hệ sinh thái startup và kinh nghiệm xây dựng sản phẩm số.',
  },
  {
    name: 'Kể Chuyện Đêm Khuya',
    slug: 'ke-chuyen-dem-khuya',
    description: 'Giọng đọc truyền cảm, truyện ngắn lắng đọng giúp thư giãn vào buổi tối.',
  },
];

const DEMO_TRACKS = [
  // V-Pop (5)
  {
    slug: 'seed-tuy-am',
    sourceFile: 'túy âm.mp3',
    title: 'Túy Âm',
    artistName: 'Xesi, Masew, Nhật Nguyễn',
    genreSlug: 'v-pop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 45800,
    createdDaysAgo: 25,
    description: 'Bản phối điện tử bắt tai kết hợp chất giọng ma mị đặc trưng của Xesi và Masew.',
  },
  {
    slug: 'seed-song-gio',
    sourceFile: 'sóng gió.mp3',
    title: 'Sóng Gió',
    artistName: 'Jack, K-ICM',
    genreSlug: 'v-pop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 42300,
    createdDaysAgo: 24,
    description: 'Ca khúc V-Pop mang âm hưởng ngũ cung kết hợp tiết tấu hiện đại đầy cao trào.',
  },
  {
    slug: 'seed-cat-doi-noi-sau',
    sourceFile: 'cắt đôi nỗi sầu.mp3',
    title: 'Cắt Đôi Nỗi Sầu',
    artistName: 'Tăng Duy Tân, Drum7',
    genreSlug: 'v-pop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 38900,
    createdDaysAgo: 21,
    description: 'Giai điệu house-pop cuốn hút, hiện đại cùng đoạn điệp khúc dễ ghi nhớ.',
  },
  {
    slug: 'seed-mat-troi-cua-em',
    sourceFile: 'mặt trời của em.mp3',
    title: 'Mặt Trời Của Em',
    artistName: 'Phương Ly, JustaTee',
    genreSlug: 'v-pop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 34200,
    createdDaysAgo: 19,
    description: 'Bản V-Pop tươi sáng, ngọt ngào với phần góp giọng ăn ý giữa Phương Ly và JustaTee.',
  },
  {
    slug: 'seed-anh-da-lac-vao',
    sourceFile: 'anh đã lạc vào.mp3',
    title: 'Anh Đã Lạc Vào',
    artistName: 'Green',
    genreSlug: 'v-pop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 24100,
    createdDaysAgo: 14,
    description: 'Ca khúc nhạc trẻ nhẹ nhàng mang sắc thái trẻ trung và lôi cuốn.',
  },

  // Pop Ballad (5)
  {
    slug: 'seed-hoa-no-khong-mau',
    sourceFile: 'hoa nở không màu.mp3',
    title: 'Hoa Nở Không Màu',
    artistName: 'Hoài Lâm',
    genreSlug: 'pop-ballad',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 41600,
    createdDaysAgo: 23,
    description: 'Bản ballad sâu lắng với giọng hát truyền cảm đầy nội lực của Hoài Lâm.',
  },
  {
    slug: 'seed-mot-buoc-yeu-van-dam-dau',
    sourceFile: 'một bước yêu vạn dặm đau.mp3',
    title: 'Một Bước Yêu Vạn Dặm Đau',
    artistName: 'Mr. Siro',
    genreSlug: 'pop-ballad',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 36700,
    createdDaysAgo: 20,
    description: 'Bản tình ca buồn đặc trưng của Mr. Siro với giai điệu piano trầm lắng.',
  },
  {
    slug: 'seed-niu-duyen',
    sourceFile: 'níu duyên.mp3',
    title: 'Níu Duyên',
    artistName: 'Lê Bảo Bình',
    genreSlug: 'pop-ballad',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 31400,
    createdDaysAgo: 17,
    description: 'Giai điệu ballad da diết kể câu chuyện tình yêu dang dở nhiều cảm xúc.',
  },
  {
    slug: 'seed-dung-nguoi-dung-thoi-diem',
    sourceFile: 'đúng người đúng thời điểm.mp3',
    title: 'Đúng Người Đúng Thời Điểm',
    artistName: 'Thanh Hưng',
    genreSlug: 'pop-ballad',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 29800,
    createdDaysAgo: 15,
    description: 'Bản Pop Ballad ấm áp về niềm tin và sự đồng hành trong tình yêu.',
  },
  {
    slug: 'seed-them-bao-nhieu-lau',
    sourceFile: 'thêm bao nhiêu lâu.mp3',
    title: 'Thêm Bao Nhiêu Lâu',
    artistName: 'Đạt G',
    genreSlug: 'pop-ballad',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 25600,
    createdDaysAgo: 12,
    description: 'Bản ballad tự sự mộc mạc với ca từ gần gũi và giai điệu dễ chạm cảm xúc.',
  },

  // Indie / Acoustic (5)
  {
    slug: 'seed-thang-tu-la-loi-noi-doi-cua-em',
    sourceFile: 'tháng tư là lời nói dối của em.mp3',
    title: 'Tháng Tư Là Lời Nói Dối Của Em',
    artistName: 'Hà Anh Tuấn',
    genreSlug: 'indie-acoustic',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 39400,
    createdDaysAgo: 22,
    description: 'Giai điệu acoustic nhẹ nhàng, sâu lắng gắn liền với những ký ức mùa tháng Tư.',
  },
  {
    slug: 'seed-hongkong1',
    sourceFile: 'hongkong1.mp3',
    title: 'Hongkong1 (Official Version)',
    artistName: 'Nguyễn Trọng Tài, San Ji, Double X',
    genreSlug: 'indie-acoustic',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 33500,
    createdDaysAgo: 18,
    description: 'Bản indie hoài niệm mang hơi thở thập niên 90 đầy phóng khoáng và lãng mạn.',
  },
  {
    slug: 'seed-duong-toi-cho-em-ve',
    sourceFile: 'đường tôi chở em về.mp3',
    title: 'Đường Tôi Chở Em Về',
    artistName: 'buitruonglinh',
    genreSlug: 'indie-acoustic',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 30200,
    createdDaysAgo: 16,
    description: 'Ca khúc indie nhẹ nhàng, trong trẻo gợi nhớ những buổi chiều tan học tuổi trẻ.',
  },
  {
    slug: 'seed-anh-sao-va-bau-troi',
    sourceFile: 'ánh sao và bầu trời.mp3',
    title: 'Ánh Sao Và Bầu Trời',
    artistName: 'T.R.I',
    genreSlug: 'indie-acoustic',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 27900,
    createdDaysAgo: 13,
    description: 'Bản acoustic dịu êm với phần hòa âm mộc mạc, thích hợp để thư giãn buổi tối.',
  },
  {
    slug: 'seed-loi-yeu-ngay-dai',
    sourceFile: 'lời yêu ngây dại.mp3',
    title: 'Lời Yêu Ngây Dại',
    artistName: 'Kha',
    genreSlug: 'indie-acoustic',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 26400,
    createdDaysAgo: 10,
    description: 'Giai điệu lo-fi indie nhẹ nhàng với lời ca mộc mạc, chân thành của Kha.',
  },

  // Rap / Hip-Hop (5)
  {
    slug: 'seed-chay-ngay-di',
    sourceFile: 'chạy ngay đi.mp3',
    title: 'Chạy Ngay Đi',
    artistName: 'Sơn Tùng M-TP',
    genreSlug: 'rap-hip-hop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 44100,
    createdDaysAgo: 26,
    description: 'Bản Hip-Hop/Trap pha R&B giàu năng lượng với phần sản xuất đậm chất hiện đại.',
  },
  {
    slug: 'seed-ngu-mot-minh',
    sourceFile: 'ngủ một mình.mp3',
    title: 'Ngủ Một Mình',
    artistName: 'HIEUTHUHAI, Negav, Kewtiie',
    genreSlug: 'rap-hip-hop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 37800,
    createdDaysAgo: 11,
    description: 'Bản Rap/Hip-Hop trẻ trung, nhịp điệu cuốn hút đến từ tổ đội Gerdnang.',
  },
  {
    slug: 'seed-yeu-5',
    sourceFile: 'yêu 5.mp3',
    title: 'Yêu 5',
    artistName: 'Rhymastic',
    genreSlug: 'rap-hip-hop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 35600,
    createdDaysAgo: 19,
    description: 'Sự kết hợp mượt mà giữa melodic rap, R&B và phần hòa âm tinh tế của Rhymastic.',
  },
  {
    slug: 'seed-chiu-cach-minh-noi-thua',
    sourceFile: 'chịu cách mình nói thua.mp3',
    title: 'Chịu Cách Mình Nói Thua',
    artistName: 'Rhyder, CoolKid, Ban',
    genreSlug: 'rap-hip-hop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 32900,
    createdDaysAgo: 9,
    description: 'Melodic Rap đầy cảm xúc với phần điệp khúc bắt tai và tiết tấu hiện đại.',
  },
  {
    slug: 'seed-nguoi-am-phu',
    sourceFile: 'người âm phủ.mp3',
    title: 'Người Âm Phủ',
    artistName: 'OSAD, VRT',
    genreSlug: 'rap-hip-hop',
    creatorKey: 'musicCreator',
    trackType: 'music',
    playCount: 28500,
    createdDaysAgo: 15,
    description: 'Bản rap thả thính vui tươi, ca từ dí dỏm từng tạo cơn sốt trong cộng đồng trẻ.',
  },

  // Podcast — Công Nghệ & Khởi Nghiệp (3)
  {
    slug: 'seed-podcast-01',
    sourceFile: 'podcast-01.mp3',
    title: '8 Cách Xây Dựng Kỳ Lân Công Nghệ Với Tỷ Lệ 1/40',
    artistName: 'BRAVE Southeast Asia Tech',
    genreSlug: 'cong-nghe-khoi-nghiep',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 12600,
    createdDaysAgo: 8,
    description: 'Phân tích 8 bài học thực chiến giúp các nhà sáng lập công nghệ Đông Nam Á mở rộng quy mô bền vững (CC BY-SA 4.0).',
  },
  {
    slug: 'seed-podcast-03',
    sourceFile: 'podcast-03.mp3',
    title: 'Hiệp Định DEFA, Quy Định Chip AI & An Ninh Mạng Cho Nền Kinh Tế Số',
    artistName: 'BRAVE Southeast Asia Tech',
    genreSlug: 'cong-nghe-khoi-nghiep',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 10900,
    createdDaysAgo: 6,
    description: 'Tổng hợp những chuyển động lớn về hạ tầng chip AI, thương mại số ASEAN và bảo mật cho doanh nghiệp công nghệ (CC BY-SA 4.0).',
  },
  {
    slug: 'seed-podcast-05',
    sourceFile: 'podcast-05.mp3',
    title: 'Từ Du Mục Kỹ Thuật Số Đến Nhà Sáng Lập Startup Tại Việt Nam',
    artistName: 'BRAVE Southeast Asia Tech',
    genreSlug: 'cong-nghe-khoi-nghiep',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 9800,
    createdDaysAgo: 4,
    description: 'Câu chuyện khởi nghiệp sản phẩm học tập qua âm thanh tại Việt Nam và hành trình tìm Product-Market Fit (CC BY-SA 4.0).',
  },

  // Podcast — Talkshow & Tâm Sự (4)
  {
    slug: 'seed-podcast-02',
    sourceFile: 'podcast-02.mp3',
    title: 'Life Abroad Ep.10: Phỏng Vấn Nhanh Du Học Sinh Thạc Sĩ Tại Pháp',
    artistName: 'Life Abroad Podcast',
    genreSlug: 'talkshow-tam-su',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 11400,
    createdDaysAgo: 12,
    description: 'Cuộc trò chuyện gần gũi về trải nghiệm học tập, hòa nhập văn hóa và cuộc sống thường ngày của du học sinh Việt tại Pháp.',
  },
  {
    slug: 'seed-podcast-04',
    sourceFile: 'podcast-04.mp3',
    title: 'Life Abroad: Bàn Chuyện Tết Tây Tết Ta',
    artistName: 'Life Abroad Podcast',
    genreSlug: 'talkshow-tam-su',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 9200,
    createdDaysAgo: 10,
    description: 'Tâm sự ngày cuối năm về cảm giác đón Tết xa nhà và những nét giao thoa thú vị giữa Tết Tây và Tết cổ truyền.',
  },
  {
    slug: 'seed-podcast-08',
    sourceFile: 'podcast-08.mp3',
    title: 'Đừng Đi Du Học Nhật Bản - Góc Nhìn Thực Tế',
    artistName: 'JAPANDUHOC',
    genreSlug: 'talkshow-tam-su',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 8700,
    createdDaysAgo: 7,
    description: 'Chia sẻ thẳng thắn những khó khăn, áp lực tài chính và điều cần chuẩn bị trước khi quyết định du học Nhật Bản.',
  },
  {
    slug: 'seed-podcast-10',
    sourceFile: 'podcast-10.mp3',
    title: 'Sống Đời Giá Trị',
    artistName: 'Thức Tỉnh (thuctinh.vn)',
    genreSlug: 'talkshow-tam-su',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 10300,
    createdDaysAgo: 5,
    description: 'Bài chia sẻ nhẹ nhàng về cách sống chậm lại, trân trọng hiện tại và tìm thấy ý nghĩa bình an trong mỗi ngày (CC BY-NC-SA 4.0).',
  },

  // Podcast — Kể Chuyện Đêm Khuya (3)
  {
    slug: 'seed-podcast-06',
    sourceFile: 'podcast-06.mp3',
    title: 'Sân Chùa Xào Xạc Gió',
    artistName: 'Thức Tỉnh (thuctinh.vn)',
    genreSlug: 'ke-chuyen-dem-khuya',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 8900,
    createdDaysAgo: 3,
    description: 'Truyện ngắn đêm khuya nhẹ nhàng, giọng đọc êm dịu mang đến cảm giác bình yên trước khi ngủ (CC BY-NC-SA 4.0).',
  },
  {
    slug: 'seed-podcast-07',
    sourceFile: 'podcast-07.mp3',
    title: 'Chim Sổ Lồng',
    artistName: 'Thức Tỉnh (thuctinh.vn)',
    genreSlug: 'ke-chuyen-dem-khuya',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 7600,
    createdDaysAgo: 2,
    description: 'Câu chuyện ngắn giàu suy ngẫm về tự do, sự buông bỏ và lòng trắc ẩn trong cuộc sống (CC BY-NC-SA 4.0).',
  },
  {
    slug: 'seed-podcast-09',
    sourceFile: 'podcast-09.mp3',
    title: 'Tấm Vé Đi Bờ Bên Kia',
    artistName: 'Thức Tỉnh (thuctinh.vn)',
    genreSlug: 'ke-chuyen-dem-khuya',
    creatorKey: 'podcastCreator',
    trackType: 'podcast',
    playCount: 8100,
    createdDaysAgo: 1,
    description: 'Truyện ngắn sâu lắng thích hợp lắng nghe vào đêm muộn để thư giãn tâm trí (CC BY-NC-SA 4.0).',
  },
];

const DEMO_PLAYLISTS = [
  {
    userKey: 'listener1',
    title: 'V-Pop & Ballad Thịnh Hành',
    description: 'Tuyển tập những bản hit V-Pop và Pop Ballad Việt nghe nhiều nhất trên Soundwave.',
    coverTrackSlug: 'seed-tuy-am',
    createdDaysAgo: 12,
    deletedDaysAgo: null,
    trackSlugs: [
      'seed-tuy-am',
      'seed-song-gio',
      'seed-cat-doi-noi-sau',
      'seed-hoa-no-khong-mau',
      'seed-mot-buoc-yeu-van-dam-dau',
      'seed-mat-troi-cua-em',
    ],
  },
  {
    userKey: 'listener1',
    title: 'Podcast Công Nghệ & Đời Sống',
    description: 'Các tập podcast chọn lọc về startup, công nghệ AI, tâm sự du học và truyện đêm khuya.',
    coverTrackSlug: 'seed-podcast-02',
    createdDaysAgo: 9,
    deletedDaysAgo: null,
    trackSlugs: [
      'seed-podcast-01',
      'seed-podcast-03',
      'seed-podcast-05',
      'seed-podcast-02',
      'seed-podcast-06',
    ],
  },
  {
    userKey: 'listener1',
    title: 'Playlist Đã Xóa Mẫu',
    description: 'Danh sách phát minh họa trạng thái xóa mềm trong cơ sở dữ liệu.',
    coverTrackSlug: null,
    createdDaysAgo: 6,
    deletedDaysAgo: 1,
    trackSlugs: [],
  },
  {
    userKey: 'listener2',
    title: 'Indie & Acoustic Học Bài',
    description: 'Giai điệu mộc mạc, dịu êm giúp tập trung khi học tập và làm đồ án.',
    coverTrackSlug: 'seed-thang-tu-la-loi-noi-doi-cua-em',
    createdDaysAgo: 10,
    deletedDaysAgo: null,
    trackSlugs: [
      'seed-thang-tu-la-loi-noi-doi-cua-em',
      'seed-hongkong1',
      'seed-duong-toi-cho-em-ve',
      'seed-anh-sao-va-bau-troi',
      'seed-loi-yeu-ngay-dai',
    ],
  },
  {
    userKey: 'listener2',
    title: 'Rap Việt Đêm Muộn',
    description: 'Tổng hợp những bản Rap & Hip-Hop Việt Nam giàu năng lượng và giai điệu cuốn hút.',
    coverTrackSlug: 'seed-chay-ngay-di',
    createdDaysAgo: 7,
    deletedDaysAgo: null,
    trackSlugs: [
      'seed-chay-ngay-di',
      'seed-ngu-mot-minh',
      'seed-yeu-5',
      'seed-chiu-cach-minh-noi-thua',
      'seed-nguoi-am-phu',
    ],
  },
];

function normalizeSeedLyrics(rawValue, sourceLabel) {
  if (typeof rawValue !== 'string') return null;
  const cleaned = rawValue.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!cleaned) return null;
  if (cleaned.includes('\0')) {
    throw new Error(`Lyrics chứa ký tự NUL không hợp lệ: ${sourceLabel}`);
  }
  if (Array.from(cleaned).length > MAX_LYRICS_CODE_POINTS) {
    throw new Error(`Lyrics vượt quá ${MAX_LYRICS_CODE_POINTS} ký tự: ${sourceLabel}`);
  }
  if (HTML_TAG_PATTERN.test(cleaned)) {
    throw new Error(`Lyrics không được chứa thẻ HTML: ${sourceLabel}`);
  }
  return cleaned;
}

function extractEmbeddedLyrics(parsedProbe, audioStream) {
  const tagSources = [parsedProbe?.format?.tags, audioStream?.tags];
  for (const tags of tagSources) {
    if (!tags || typeof tags !== 'object') continue;
    for (const [key, value] of Object.entries(tags)) {
      if (/^(?:lyrics(?:[-_].+)?|uslt)$/i.test(key) && typeof value === 'string' && value.trim()) {
        return value;
      }
    }
  }
  return null;
}

async function loadLyricsFromFile(trackSpec) {
  const baseName = path.parse(trackSpec.sourceFile).name;
  const candidates = [
    `${baseName}.lrc`,
    `${trackSpec.slug}.lrc`,
    `${baseName}.txt`,
    `${trackSpec.slug}.txt`,
  ];

  for (const filename of candidates) {
    const filePath = path.join(SEED_LYRICS_DIR, filename);
    let raw;
    try {
      raw = await readFile(filePath, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') continue;
      throw error;
    }
    const normalized = normalizeSeedLyrics(raw, filePath);
    if (normalized) return normalized;
  }

  return null;
}

async function probeAudioAndCover(sourcePath) {
  const { stdout } = await execFileAsync(
    FFPROBE_PATH,
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', sourcePath],
    { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
  );
  const parsed = JSON.parse(stdout);
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const audioStream = streams.find((stream) => stream.codec_type === 'audio' && stream.codec_name === 'mp3');
  if (!audioStream) {
    throw new Error(`File không phải định dạng MP3 hợp lệ: ${sourcePath}`);
  }
  const rawDuration = Number(parsed?.format?.duration ?? audioStream.duration);
  if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
    throw new Error(`Không xác định được thời lượng của file: ${sourcePath}`);
  }
  const hasEmbeddedCover = streams.some(
    (stream) => stream.codec_type === 'video' && stream.disposition?.attached_pic === 1,
  );
  const embeddedLyrics = extractEmbeddedLyrics(parsed, audioStream);
  return {
    duration: Math.ceil(rawDuration),
    hasEmbeddedCover,
    embeddedLyrics,
  };
}

async function extractAndNormalizeCover(sourcePath, outputPath) {
  const { stdout } = await execFileAsync(
    FFMPEG_PATH,
    ['-v', 'error', '-i', sourcePath, '-map', '0:v:0', '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-'],
    { encoding: 'buffer', windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
  );
  await sharp(stdout)
    .rotate()
    .resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toFile(outputPath);
}

async function prepareTrackMedia(trackSpec) {
  const sourcePath = path.join(SEED_AUDIO_DIR, trackSpec.sourceFile);
  await stat(sourcePath);

  const audioFilename = `${trackSpec.slug}.mp3`;
  const destAudioPath = path.join(UPLOAD_AUDIO_DIR, audioFilename);
  await copyFile(sourcePath, destAudioPath);

  const { duration, hasEmbeddedCover, embeddedLyrics } = await probeAudioAndCover(sourcePath);

  let coverImagePath = null;
  if (hasEmbeddedCover) {
    const coverFilename = `${trackSpec.slug}.jpg`;
    const destCoverPath = path.join(UPLOAD_IMAGES_DIR, coverFilename);
    await extractAndNormalizeCover(sourcePath, destCoverPath);
    coverImagePath = `/uploads/images/${coverFilename}`;
  }

  let lyrics = null;
  if (trackSpec.trackType === 'music') {
    lyrics = await loadLyricsFromFile(trackSpec);
    if (!lyrics && embeddedLyrics) {
      lyrics = normalizeSeedLyrics(embeddedLyrics, sourcePath);
    }
  }

  return {
    duration,
    audioFilePath: `audio/${audioFilename}`,
    coverImagePath,
    lyrics,
  };
}

async function main() {
  const databaseUrl = readDatabaseUrl('DATABASE_URL');
  const pool = createDatabasePool(databaseUrl);
  const prisma = createPrismaClient(pool);

  try {
    await Promise.all([
      mkdir(UPLOAD_AUDIO_DIR, { recursive: true }),
      mkdir(UPLOAD_IMAGES_DIR, { recursive: true }),
    ]);

    const passwordHash = await hashPassword(DEMO_PASSWORD);

    // 1. Seed Users
    const usersByKey = new Map();
    for (const spec of DEMO_USERS) {
      const user = await prisma.user.upsert({
        where: { email: spec.email },
        update: {
          username: spec.username,
          passwordHash,
          role: spec.role,
          avatarUrl: spec.avatarUrl,
          emailVerifiedAt: daysAgo(spec.verifiedDaysAgo),
          deletedAt: spec.deletedDaysAgo === null ? null : daysAgo(spec.deletedDaysAgo),
        },
        create: {
          username: spec.username,
          email: spec.email,
          passwordHash,
          role: spec.role,
          avatarUrl: spec.avatarUrl,
          createdAt: daysAgo(spec.createdDaysAgo),
          emailVerifiedAt: daysAgo(spec.verifiedDaysAgo),
          deletedAt: spec.deletedDaysAgo === null ? null : daysAgo(spec.deletedDaysAgo),
        },
      });
      usersByKey.set(spec.key, user);
    }

    // 2. Seed Creator Applications
    const adminUser = usersByKey.get('admin');
    for (const spec of DEMO_CREATOR_APPLICATIONS) {
      const applicant = usersByKey.get(spec.userKey);
      const existing = await prisma.creatorApplication.findFirst({
        where: { userId: applicant.id, status: spec.status },
      });
      const submittedAt = daysAgo(spec.submittedDaysAgo);
      const reviewedAt = spec.reviewedDaysAgo === null ? null : daysAgo(spec.reviewedDaysAgo);
      const payload = {
        submittedChannelName: spec.submittedChannelName,
        submittedBio: spec.submittedBio,
        activityField: spec.activityField,
        status: spec.status,
        submittedAt,
        reviewedBy: spec.status === 'pending' ? null : adminUser.id,
        reviewedAt,
        rejectionReason: spec.rejectionReason,
        channelName: spec.channelName,
        channelBio: spec.channelBio,
      };
      if (existing) {
        await prisma.creatorApplication.update({
          where: { id: existing.id },
          data: payload,
        });
      } else {
        await prisma.creatorApplication.create({
          data: {
            userId: applicant.id,
            ...payload,
          },
        });
      }
    }

    // 3. Seed Genres (7 genres)
    const genresBySlug = new Map();
    for (const spec of DEMO_GENRES) {
      const genre = await prisma.genre.upsert({
        where: { slug: spec.slug },
        update: {
          name: spec.name,
          description: spec.description,
        },
        create: spec,
      });
      genresBySlug.set(spec.slug, genre);
    }

    // 4. Copy Media, Extract Covers, Load Lyrics, and Seed 30 Tracks
    const tracksBySlug = new Map();
    let extractedCovers = 0;
    let seededLyrics = 0;
    for (const spec of DEMO_TRACKS) {
      const media = await prepareTrackMedia(spec);
      if (media.coverImagePath) extractedCovers += 1;

      const genre = genresBySlug.get(spec.genreSlug);
      const creator = usersByKey.get(spec.creatorKey);
      const searchText = normalizeSearchText(`${spec.title} ${spec.artistName}`);
      const existing = await prisma.track.findFirst({
        where: { audioFilePath: media.audioFilePath },
      });

      const resolvedLyrics = spec.trackType === 'music'
        ? (media.lyrics ?? existing?.lyrics ?? null)
        : null;
      if (resolvedLyrics) seededLyrics += 1;

      const payload = {
        title: spec.title,
        artistName: spec.artistName,
        genreId: genre.id,
        creatorId: creator.id,
        trackType: spec.trackType,
        duration: media.duration,
        audioFilePath: media.audioFilePath,
        coverImagePath: media.coverImagePath,
        searchText,
        playCount: spec.playCount,
        createdAt: daysAgo(spec.createdDaysAgo),
        deletedAt: null,
        lyrics: resolvedLyrics,
        description: spec.description,
      };

      const track = existing
        ? await prisma.track.update({ where: { id: existing.id }, data: payload })
        : await prisma.track.create({ data: payload });

      tracksBySlug.set(spec.slug, track);
    }

    // 5. Seed Playlists and PlaylistTracks
    let seededPlaylistTracks = 0;
    for (const spec of DEMO_PLAYLISTS) {
      const owner = usersByKey.get(spec.userKey);
      const coverTrack = spec.coverTrackSlug ? tracksBySlug.get(spec.coverTrackSlug) : null;
      const existing = await prisma.playlist.findFirst({
        where: { userId: owner.id, title: spec.title },
      });

      const payload = {
        title: spec.title,
        description: spec.description,
        coverImagePath: coverTrack?.coverImagePath ?? null,
        createdAt: daysAgo(spec.createdDaysAgo),
        deletedAt: spec.deletedDaysAgo === null ? null : daysAgo(spec.deletedDaysAgo),
      };

      const playlist = existing
        ? await prisma.playlist.update({ where: { id: existing.id }, data: payload })
        : await prisma.playlist.create({ data: { userId: owner.id, ...payload } });

      await prisma.$transaction(async (tx) => {
        await tx.playlistTrack.deleteMany({ where: { playlistId: playlist.id } });
        if (spec.trackSlugs.length > 0) {
          await tx.playlistTrack.createMany({
            data: spec.trackSlugs.map((slug, index) => ({
              playlistId: playlist.id,
              trackId: tracksBySlug.get(slug).id,
              sortOrder: index + 1,
              addedAt: daysAgo(Math.max(0, spec.createdDaysAgo - index)),
            })),
          });
        }
      });
      seededPlaylistTracks += spec.trackSlugs.length;
    }

    console.log('Seed Soundwave demo data thành công:');
    console.log(`- Users: ${usersByKey.size} (mật khẩu chung: ${DEMO_PASSWORD})`);
    console.log(`- Creator applications: ${DEMO_CREATOR_APPLICATIONS.length}`);
    console.log(`- Genres: ${genresBySlug.size}`);
    console.log(`- Tracks: ${tracksBySlug.size} (20 music + 10 podcast, trích ảnh bìa: ${extractedCovers}, có lyrics: ${seededLyrics})`);
    console.log(`- Playlists: ${DEMO_PLAYLISTS.length} (${seededPlaylistTracks} playlist_tracks)`);
    console.log(`- Media root: ${MEDIA_ROOT}`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Seed thất bại:', error);
  process.exit(1);
});
