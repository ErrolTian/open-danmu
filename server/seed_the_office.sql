-- Seed sample episode: The Office (US) S01E01 - Pilot (TMDB ID: 2316)

INSERT OR IGNORE INTO episodes (id, title, created_at)
VALUES ('tmdb:2316:s01:e01', 'The Office (US) S01E01 - Pilot', 1735470000000);

INSERT OR IGNORE INTO comments (id, episode_id, time_sec, text, color, author_hash, reports, created_at) VALUES
  ('seed_c_01', 'tmdb:2316:s01:e01', 3, '梦开始的地方！Dunder Mifflin 斯克兰顿分部！', '#ffffff', 'seed', 0, 1735470000001),
  ('seed_c_02', 'tmdb:2316:s01:e01', 7, '前方高能：迈克尔的尴尬美学正式启动', '#ffffff', 'seed', 0, 1735470000002),
  ('seed_c_03', 'tmdb:2316:s01:e01', 12, '这剧第一季有点尬，挺过去第二季直接封神', '#ffffff', 'seed', 0, 1735470000003),
  ('seed_c_04', 'tmdb:2316:s01:e01', 18, 'Jim 看镜头的经典眼神杀要来了哈哈哈', '#ffffff', 'seed', 0, 1735470000004),
  ('seed_c_05', 'tmdb:2316:s01:e01', 26, 'World''s Best Boss 杯子居然是自己买的笑死', '#ffffff', 'seed', 0, 1735470000005),
  ('seed_c_06', 'tmdb:2316:s01:e01', 40, 'Pam 好温柔啊，这时候还和 Roy 订着婚', '#ffffff', 'seed', 0, 1735470000006),
  ('seed_c_07', 'tmdb:2316:s01:e01', 55, 'Dwight 登场！我的甜菜农场主！', '#ffffff', 'seed', 0, 1735470000007),
  ('seed_c_08', 'tmdb:2316:s01:e01', 75, '果冻订书机！！美剧史名场面预警！', '#fde047', 'seed', 0, 1735470000008),
  ('seed_c_09', 'tmdb:2316:s01:e01', 95, 'Michael: 我觉得自己更像是大家的朋友，然后才是老板', '#ffffff', 'seed', 0, 1735470000009),
  ('seed_c_10', 'tmdb:2316:s01:e01', 130, '每次 Michael 讲冷笑话，摄影师切特写我都脚趾抠地', '#ffffff', 'seed', 0, 1735470000010),
  ('seed_c_11', 'tmdb:2316:s01:e01', 180, 'Ryan 第一集还是个老实巴交的实习生，谁能想到后面...', '#ffffff', 'seed', 0, 1735470000011),
  ('seed_c_12', 'tmdb:2316:s01:e01', 240, 'Dwight: Assistant TO the Regional Manager! 永远的梗', '#ffffff', 'seed', 0, 1735470000012);

INSERT OR IGNORE INTO trivia (id, episode_id, time_sec, duration_sec, category, title, content, source, created_at) VALUES
  ('seed_t_01', 'tmdb:2316:s01:e01', 4, 9, '彩蛋', '美版 vs 英版第一集', '美版《The Office》第一集几乎逐字照搬了 Ricky Gervais 的英版原剧剧本，所以整体氛围偏冷、偏尴尬；从第二季开始编剧转向美式温情喜剧，口碑彻底起飞。', 'seed', 1735470000001),
  ('seed_t_02', 'tmdb:2316:s01:e01', 24, 9, '文化梗', 'World''s Best Boss 马克杯', 'Michael 桌上那只“世界最佳老板”杯子不是员工送的，而是他在美国连锁搞笑礼品店 Spencer''s Gifts 自己买来摆拍的，奠定了他极度渴望被喜爱的核心人设。', 'seed', 1735470000002),
  ('seed_t_03', 'tmdb:2316:s01:e01', 52, 9, '人物', '伪纪录片（Mockumentary）手法', '本剧采用无现场笑声罐头、手持晃动镜头+单人采访的伪纪录片风格。每当办公室发生荒诞瞬间，Jim 默契地转头盯镜头，成了全剧最具标志性的“打破第四面墙”笑点。', 'seed', 1735470000003),
  ('seed_t_04', 'tmdb:2316:s01:e01', 74, 10, '彩蛋', '果冻订书机（Stapler in Jell-O）', 'Jim 把 Dwight 的订书机封进果冻的恶作剧源自英版经典桥段，后来成为整个美剧史上最著名的办公室恶作剧之一。剧组道具师为此专门测试了好几种明胶配比防止塌陷。', 'seed', 1735470000004),
  ('seed_t_05', 'tmdb:2316:s01:e01', 125, 9, '俚语笑点', 'Downsizing（裁员）的职场黑话', '美式职场常用 downsizing / right-sizing 等委婉词来包装裁员（layoff）。剧中老板们一边安抚“只是优化架构”，一边人人自危，精准讽刺了千禧年初的美国白领文化。', 'seed', 1735470000005);
