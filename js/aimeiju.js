// 爱美剧 aimeiju4.com TVBox JS 源 (2026-12-30)
// 大类照网站导航: 首页/电影/连续剧/短剧/动漫/综艺/今日更新/排行榜
// 首页8板块(近期热播/最新更新/热门TOP20/电影/连续剧/短剧/动漫/综艺); 分类筛选照电影页全量 剧情41/地区22/年份32/语言18/排序3
// MacCMS vodshow 12段 / voddetail / vodplay player_aaaa; 备用 aimeiju3/2/1/org 自动测速选最快
const HOSTS=["https://www.aimeiju4.com","https://www.aimeiju3.com","https://aimeiju.org","https://www.aimeiju2.com","https://aimeiju4.com","https://aimeiju3.com","https://aimeiju2.com","https://aimeiju1.com"];
const NAME="爱美剧",DIAG="aimeiju-diag";
const TREE={"classes": [{"type_id": "home", "type_name": "首页"}, {"type_id": "1", "type_name": "电影"}, {"type_id": "2", "type_name": "连续剧"}, {"type_id": "126", "type_name": "短剧"}, {"type_id": "4", "type_name": "动漫"}, {"type_id": "3", "type_name": "综艺"}, {"type_id": "today", "type_name": "今日更新"}, {"type_id": "rank", "type_name": "排行榜"}], "filters": {"home": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "近期热播", "v": "近期热播"}, {"n": "最新更新", "v": "最新更新"}, {"n": "热门 TOP 20", "v": "热门 TOP 20"}, {"n": "电影", "v": "电影"}, {"n": "连续剧", "v": "连续剧"}, {"n": "短剧", "v": "短剧"}, {"n": "动漫", "v": "动漫"}, {"n": "综艺", "v": "综艺"}]}], "1": [{"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "Netflix", "v": "Netflix"}, {"n": "仙侠", "v": "仙侠"}, {"n": "剧情", "v": "剧情"}, {"n": "科幻", "v": "科幻"}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "冒险", "v": "冒险"}, {"n": "儿童", "v": "儿童"}, {"n": "歌舞", "v": "歌舞"}, {"n": "音乐", "v": "音乐"}, {"n": "奇幻", "v": "奇幻"}, {"n": "动画", "v": "动画"}, {"n": "恐怖", "v": "恐怖"}, {"n": "惊悚", "v": "惊悚"}, {"n": "丧尸", "v": "丧尸"}, {"n": "战争", "v": "战争"}, {"n": "传记", "v": "传记"}, {"n": "纪录", "v": "纪录"}, {"n": "犯罪", "v": "犯罪"}, {"n": "悬疑", "v": "悬疑"}, {"n": "西部", "v": "西部"}, {"n": "灾难", "v": "灾难"}, {"n": "古装", "v": "古装"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "短片", "v": "短片"}, {"n": "校园", "v": "校园"}, {"n": "文艺", "v": "文艺"}, {"n": "运动", "v": "运动"}, {"n": "青春", "v": "青春"}, {"n": "同性", "v": "同性"}, {"n": "励志", "v": "励志"}, {"n": "人性", "v": "人性"}, {"n": "美食", "v": "美食"}, {"n": "女性", "v": "女性"}, {"n": "治愈", "v": "治愈"}, {"n": "历史", "v": "历史"}, {"n": "真人秀", "v": "真人秀"}, {"n": "脱口秀", "v": "脱口秀"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "大陆"}, {"n": "香港", "v": "香港"}, {"n": "台湾", "v": "台湾"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "法国", "v": "法国"}, {"n": "德国", "v": "德国"}, {"n": "印度", "v": "印度"}, {"n": "泰国", "v": "泰国"}, {"n": "丹麦", "v": "丹麦"}, {"n": "瑞典", "v": "瑞典"}, {"n": "巴西", "v": "巴西"}, {"n": "加拿大", "v": "加拿大"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "意大利", "v": "意大利"}, {"n": "比利时", "v": "比利时"}, {"n": "爱尔兰", "v": "爱尔兰"}, {"n": "西班牙", "v": "西班牙"}, {"n": "澳大利亚", "v": "澳大利亚"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}, {"n": "2009", "v": "2009"}, {"n": "2008", "v": "2008"}, {"n": "2007", "v": "2007"}, {"n": "2006", "v": "2006"}, {"n": "2005", "v": "2005"}, {"n": "2004", "v": "2004"}, {"n": "2003", "v": "2003"}, {"n": "2002", "v": "2002"}, {"n": "2001", "v": "2001"}, {"n": "2000", "v": "2000"}, {"n": "90年代", "v": "90年代"}, {"n": "80年代", "v": "80年代"}, {"n": "70年代", "v": "70年代"}, {"n": "更早", "v": "更早"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "英语", "v": "英语"}, {"n": "法语", "v": "法语"}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "泰语", "v": "泰语"}, {"n": "德语", "v": "德语"}, {"n": "俄语", "v": "俄语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "丹麦语", "v": "丹麦语"}, {"n": "波兰语", "v": "波兰语"}, {"n": "瑞典语", "v": "瑞典语"}, {"n": "印地语", "v": "印地语"}, {"n": "挪威语", "v": "挪威语"}, {"n": "意大利语", "v": "意大利语"}, {"n": "西班牙语", "v": "西班牙语"}]}, {"key": "by", "name": "排序", "value": [{"n": "最新", "v": "time"}, {"n": "最热", "v": "hits"}, {"n": "评分", "v": "score"}]}], "2": [{"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "Netflix", "v": "Netflix"}, {"n": "仙侠", "v": "仙侠"}, {"n": "剧情", "v": "剧情"}, {"n": "科幻", "v": "科幻"}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "冒险", "v": "冒险"}, {"n": "儿童", "v": "儿童"}, {"n": "歌舞", "v": "歌舞"}, {"n": "音乐", "v": "音乐"}, {"n": "奇幻", "v": "奇幻"}, {"n": "动画", "v": "动画"}, {"n": "恐怖", "v": "恐怖"}, {"n": "惊悚", "v": "惊悚"}, {"n": "丧尸", "v": "丧尸"}, {"n": "战争", "v": "战争"}, {"n": "传记", "v": "传记"}, {"n": "纪录", "v": "纪录"}, {"n": "犯罪", "v": "犯罪"}, {"n": "悬疑", "v": "悬疑"}, {"n": "西部", "v": "西部"}, {"n": "灾难", "v": "灾难"}, {"n": "古装", "v": "古装"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "短片", "v": "短片"}, {"n": "校园", "v": "校园"}, {"n": "文艺", "v": "文艺"}, {"n": "运动", "v": "运动"}, {"n": "青春", "v": "青春"}, {"n": "同性", "v": "同性"}, {"n": "励志", "v": "励志"}, {"n": "人性", "v": "人性"}, {"n": "美食", "v": "美食"}, {"n": "女性", "v": "女性"}, {"n": "治愈", "v": "治愈"}, {"n": "历史", "v": "历史"}, {"n": "真人秀", "v": "真人秀"}, {"n": "脱口秀", "v": "脱口秀"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "大陆"}, {"n": "香港", "v": "香港"}, {"n": "台湾", "v": "台湾"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "法国", "v": "法国"}, {"n": "德国", "v": "德国"}, {"n": "印度", "v": "印度"}, {"n": "泰国", "v": "泰国"}, {"n": "丹麦", "v": "丹麦"}, {"n": "瑞典", "v": "瑞典"}, {"n": "巴西", "v": "巴西"}, {"n": "加拿大", "v": "加拿大"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "意大利", "v": "意大利"}, {"n": "比利时", "v": "比利时"}, {"n": "爱尔兰", "v": "爱尔兰"}, {"n": "西班牙", "v": "西班牙"}, {"n": "澳大利亚", "v": "澳大利亚"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}, {"n": "2009", "v": "2009"}, {"n": "2008", "v": "2008"}, {"n": "2007", "v": "2007"}, {"n": "2006", "v": "2006"}, {"n": "2005", "v": "2005"}, {"n": "2004", "v": "2004"}, {"n": "2003", "v": "2003"}, {"n": "2002", "v": "2002"}, {"n": "2001", "v": "2001"}, {"n": "2000", "v": "2000"}, {"n": "90年代", "v": "90年代"}, {"n": "80年代", "v": "80年代"}, {"n": "70年代", "v": "70年代"}, {"n": "更早", "v": "更早"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "英语", "v": "英语"}, {"n": "法语", "v": "法语"}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "泰语", "v": "泰语"}, {"n": "德语", "v": "德语"}, {"n": "俄语", "v": "俄语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "丹麦语", "v": "丹麦语"}, {"n": "波兰语", "v": "波兰语"}, {"n": "瑞典语", "v": "瑞典语"}, {"n": "印地语", "v": "印地语"}, {"n": "挪威语", "v": "挪威语"}, {"n": "意大利语", "v": "意大利语"}, {"n": "西班牙语", "v": "西班牙语"}]}, {"key": "by", "name": "排序", "value": [{"n": "最新", "v": "time"}, {"n": "最热", "v": "hits"}, {"n": "评分", "v": "score"}]}], "126": [{"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "Netflix", "v": "Netflix"}, {"n": "仙侠", "v": "仙侠"}, {"n": "剧情", "v": "剧情"}, {"n": "科幻", "v": "科幻"}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "冒险", "v": "冒险"}, {"n": "儿童", "v": "儿童"}, {"n": "歌舞", "v": "歌舞"}, {"n": "音乐", "v": "音乐"}, {"n": "奇幻", "v": "奇幻"}, {"n": "动画", "v": "动画"}, {"n": "恐怖", "v": "恐怖"}, {"n": "惊悚", "v": "惊悚"}, {"n": "丧尸", "v": "丧尸"}, {"n": "战争", "v": "战争"}, {"n": "传记", "v": "传记"}, {"n": "纪录", "v": "纪录"}, {"n": "犯罪", "v": "犯罪"}, {"n": "悬疑", "v": "悬疑"}, {"n": "西部", "v": "西部"}, {"n": "灾难", "v": "灾难"}, {"n": "古装", "v": "古装"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "短片", "v": "短片"}, {"n": "校园", "v": "校园"}, {"n": "文艺", "v": "文艺"}, {"n": "运动", "v": "运动"}, {"n": "青春", "v": "青春"}, {"n": "同性", "v": "同性"}, {"n": "励志", "v": "励志"}, {"n": "人性", "v": "人性"}, {"n": "美食", "v": "美食"}, {"n": "女性", "v": "女性"}, {"n": "治愈", "v": "治愈"}, {"n": "历史", "v": "历史"}, {"n": "真人秀", "v": "真人秀"}, {"n": "脱口秀", "v": "脱口秀"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "大陆"}, {"n": "香港", "v": "香港"}, {"n": "台湾", "v": "台湾"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "法国", "v": "法国"}, {"n": "德国", "v": "德国"}, {"n": "印度", "v": "印度"}, {"n": "泰国", "v": "泰国"}, {"n": "丹麦", "v": "丹麦"}, {"n": "瑞典", "v": "瑞典"}, {"n": "巴西", "v": "巴西"}, {"n": "加拿大", "v": "加拿大"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "意大利", "v": "意大利"}, {"n": "比利时", "v": "比利时"}, {"n": "爱尔兰", "v": "爱尔兰"}, {"n": "西班牙", "v": "西班牙"}, {"n": "澳大利亚", "v": "澳大利亚"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}, {"n": "2009", "v": "2009"}, {"n": "2008", "v": "2008"}, {"n": "2007", "v": "2007"}, {"n": "2006", "v": "2006"}, {"n": "2005", "v": "2005"}, {"n": "2004", "v": "2004"}, {"n": "2003", "v": "2003"}, {"n": "2002", "v": "2002"}, {"n": "2001", "v": "2001"}, {"n": "2000", "v": "2000"}, {"n": "90年代", "v": "90年代"}, {"n": "80年代", "v": "80年代"}, {"n": "70年代", "v": "70年代"}, {"n": "更早", "v": "更早"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "英语", "v": "英语"}, {"n": "法语", "v": "法语"}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "泰语", "v": "泰语"}, {"n": "德语", "v": "德语"}, {"n": "俄语", "v": "俄语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "丹麦语", "v": "丹麦语"}, {"n": "波兰语", "v": "波兰语"}, {"n": "瑞典语", "v": "瑞典语"}, {"n": "印地语", "v": "印地语"}, {"n": "挪威语", "v": "挪威语"}, {"n": "意大利语", "v": "意大利语"}, {"n": "西班牙语", "v": "西班牙语"}]}, {"key": "by", "name": "排序", "value": [{"n": "最新", "v": "time"}, {"n": "最热", "v": "hits"}, {"n": "评分", "v": "score"}]}], "4": [{"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "Netflix", "v": "Netflix"}, {"n": "仙侠", "v": "仙侠"}, {"n": "剧情", "v": "剧情"}, {"n": "科幻", "v": "科幻"}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "冒险", "v": "冒险"}, {"n": "儿童", "v": "儿童"}, {"n": "歌舞", "v": "歌舞"}, {"n": "音乐", "v": "音乐"}, {"n": "奇幻", "v": "奇幻"}, {"n": "动画", "v": "动画"}, {"n": "恐怖", "v": "恐怖"}, {"n": "惊悚", "v": "惊悚"}, {"n": "丧尸", "v": "丧尸"}, {"n": "战争", "v": "战争"}, {"n": "传记", "v": "传记"}, {"n": "纪录", "v": "纪录"}, {"n": "犯罪", "v": "犯罪"}, {"n": "悬疑", "v": "悬疑"}, {"n": "西部", "v": "西部"}, {"n": "灾难", "v": "灾难"}, {"n": "古装", "v": "古装"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "短片", "v": "短片"}, {"n": "校园", "v": "校园"}, {"n": "文艺", "v": "文艺"}, {"n": "运动", "v": "运动"}, {"n": "青春", "v": "青春"}, {"n": "同性", "v": "同性"}, {"n": "励志", "v": "励志"}, {"n": "人性", "v": "人性"}, {"n": "美食", "v": "美食"}, {"n": "女性", "v": "女性"}, {"n": "治愈", "v": "治愈"}, {"n": "历史", "v": "历史"}, {"n": "真人秀", "v": "真人秀"}, {"n": "脱口秀", "v": "脱口秀"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "大陆"}, {"n": "香港", "v": "香港"}, {"n": "台湾", "v": "台湾"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "法国", "v": "法国"}, {"n": "德国", "v": "德国"}, {"n": "印度", "v": "印度"}, {"n": "泰国", "v": "泰国"}, {"n": "丹麦", "v": "丹麦"}, {"n": "瑞典", "v": "瑞典"}, {"n": "巴西", "v": "巴西"}, {"n": "加拿大", "v": "加拿大"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "意大利", "v": "意大利"}, {"n": "比利时", "v": "比利时"}, {"n": "爱尔兰", "v": "爱尔兰"}, {"n": "西班牙", "v": "西班牙"}, {"n": "澳大利亚", "v": "澳大利亚"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}, {"n": "2009", "v": "2009"}, {"n": "2008", "v": "2008"}, {"n": "2007", "v": "2007"}, {"n": "2006", "v": "2006"}, {"n": "2005", "v": "2005"}, {"n": "2004", "v": "2004"}, {"n": "2003", "v": "2003"}, {"n": "2002", "v": "2002"}, {"n": "2001", "v": "2001"}, {"n": "2000", "v": "2000"}, {"n": "90年代", "v": "90年代"}, {"n": "80年代", "v": "80年代"}, {"n": "70年代", "v": "70年代"}, {"n": "更早", "v": "更早"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "英语", "v": "英语"}, {"n": "法语", "v": "法语"}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "泰语", "v": "泰语"}, {"n": "德语", "v": "德语"}, {"n": "俄语", "v": "俄语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "丹麦语", "v": "丹麦语"}, {"n": "波兰语", "v": "波兰语"}, {"n": "瑞典语", "v": "瑞典语"}, {"n": "印地语", "v": "印地语"}, {"n": "挪威语", "v": "挪威语"}, {"n": "意大利语", "v": "意大利语"}, {"n": "西班牙语", "v": "西班牙语"}]}, {"key": "by", "name": "排序", "value": [{"n": "最新", "v": "time"}, {"n": "最热", "v": "hits"}, {"n": "评分", "v": "score"}]}], "3": [{"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "Netflix", "v": "Netflix"}, {"n": "仙侠", "v": "仙侠"}, {"n": "剧情", "v": "剧情"}, {"n": "科幻", "v": "科幻"}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "冒险", "v": "冒险"}, {"n": "儿童", "v": "儿童"}, {"n": "歌舞", "v": "歌舞"}, {"n": "音乐", "v": "音乐"}, {"n": "奇幻", "v": "奇幻"}, {"n": "动画", "v": "动画"}, {"n": "恐怖", "v": "恐怖"}, {"n": "惊悚", "v": "惊悚"}, {"n": "丧尸", "v": "丧尸"}, {"n": "战争", "v": "战争"}, {"n": "传记", "v": "传记"}, {"n": "纪录", "v": "纪录"}, {"n": "犯罪", "v": "犯罪"}, {"n": "悬疑", "v": "悬疑"}, {"n": "西部", "v": "西部"}, {"n": "灾难", "v": "灾难"}, {"n": "古装", "v": "古装"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "短片", "v": "短片"}, {"n": "校园", "v": "校园"}, {"n": "文艺", "v": "文艺"}, {"n": "运动", "v": "运动"}, {"n": "青春", "v": "青春"}, {"n": "同性", "v": "同性"}, {"n": "励志", "v": "励志"}, {"n": "人性", "v": "人性"}, {"n": "美食", "v": "美食"}, {"n": "女性", "v": "女性"}, {"n": "治愈", "v": "治愈"}, {"n": "历史", "v": "历史"}, {"n": "真人秀", "v": "真人秀"}, {"n": "脱口秀", "v": "脱口秀"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "大陆"}, {"n": "香港", "v": "香港"}, {"n": "台湾", "v": "台湾"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "法国", "v": "法国"}, {"n": "德国", "v": "德国"}, {"n": "印度", "v": "印度"}, {"n": "泰国", "v": "泰国"}, {"n": "丹麦", "v": "丹麦"}, {"n": "瑞典", "v": "瑞典"}, {"n": "巴西", "v": "巴西"}, {"n": "加拿大", "v": "加拿大"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "意大利", "v": "意大利"}, {"n": "比利时", "v": "比利时"}, {"n": "爱尔兰", "v": "爱尔兰"}, {"n": "西班牙", "v": "西班牙"}, {"n": "澳大利亚", "v": "澳大利亚"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}, {"n": "2009", "v": "2009"}, {"n": "2008", "v": "2008"}, {"n": "2007", "v": "2007"}, {"n": "2006", "v": "2006"}, {"n": "2005", "v": "2005"}, {"n": "2004", "v": "2004"}, {"n": "2003", "v": "2003"}, {"n": "2002", "v": "2002"}, {"n": "2001", "v": "2001"}, {"n": "2000", "v": "2000"}, {"n": "90年代", "v": "90年代"}, {"n": "80年代", "v": "80年代"}, {"n": "70年代", "v": "70年代"}, {"n": "更早", "v": "更早"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "英语", "v": "英语"}, {"n": "法语", "v": "法语"}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "泰语", "v": "泰语"}, {"n": "德语", "v": "德语"}, {"n": "俄语", "v": "俄语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "丹麦语", "v": "丹麦语"}, {"n": "波兰语", "v": "波兰语"}, {"n": "瑞典语", "v": "瑞典语"}, {"n": "印地语", "v": "印地语"}, {"n": "挪威语", "v": "挪威语"}, {"n": "意大利语", "v": "意大利语"}, {"n": "西班牙语", "v": "西班牙语"}]}, {"key": "by", "name": "排序", "value": [{"n": "最新", "v": "time"}, {"n": "最热", "v": "hits"}, {"n": "评分", "v": "score"}]}]}};
const CLASSES=TREE.classes,FILTERS=TREE.filters;

import {dual, httpFull, isLegacy} from "../lib/dual.js";
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="",lastPlayDiag="";const sidsByVid={};
const cache={};
function decode(s){return String(s||"").replace(/&#(\d+);/g,function(m,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").trim();}
function strip(s){return decode(String(s||"").replace(/<[^>]+>/g," ").replace(/\s+/g," "));}
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>140?s.slice(0,140):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagItem(stage,e){return{vod_id:DIAG,vod_name:"⚠ "+NAME+"请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)};}
function diagPage(pg,stage,e){return{list:[diagItem(stage,e)],page:pg||1,pagecount:pg||1,limit:24,total:1};}
function emptyPage(pg){const p=Math.max(1,parseInt(pg)||1);return{list:[],page:p,pagecount:p,limit:24,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
function garbled(s){const h=String(s||"").slice(0,260);let b=0;for(let i=0;i<h.length;i++){const c=h.charCodeAt(i);if(c===0xFFFD||(c<32&&c!==10&&c!==13&&c!==9))b++;}return b>4;}
async function fetchUrl(url,budgetMs,opts){
 const t0=Date.now();opts=opts||{};
 const headers=Object.assign({"User-Agent":UA,"Accept-Encoding":"identity","Accept-Language":"zh-CN,zh;q=0.9"},opts.headers||{});
 const o={headers:headers,timeout:budgetMs||9000};
 if(opts.method)o.method=opts.method;
 if(opts.body!==undefined)o.body=opts.body;
 let r=await httpFull(url,o);
 if(r.code<400&&garbled(r.content)){const h2=Object.assign({},headers);delete h2["Accept-Encoding"];r=await httpFull(url,Object.assign({},o,{headers:h2}));}
 lastAttempts=url.replace(/^https?:\/\//,"").slice(0,60)+":"+r.code+"/"+(Date.now()-t0)+"ms";
 if(r.code>=400)throw new Error("HTTP "+r.code+" "+String(r.content||"").slice(0,80));
 if(!r.content||r.content.length<20)throw new Error("空响应 len="+(r.content||"").length);
 return r.content;
}
// 备用域名自动测速选最快: 新壳并行竞速硬截止记住胜出; 旧壳串行短超时
async function fetchPath(path,budgetMs,useCache,optsFn){
 if(useCache&&cache[path]&&Date.now()-cache[path].t<180000)return cache[path].html;
 const budget=budgetMs||9000,deadline=Date.now()+budget;
 const hosts=[goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
 function attempt(h,ms){return fetchUrl(h+path,ms,optsFn?optsFn(h):null).then(function(html){return{host:h,html:html};});}
 if(!isLegacy()){
  const raceHosts=hosts.slice(0,3);
  const attempts=raceHosts.map(function(h){return attempt(h,budget);});
  const winner=await new Promise(function(resolve){
   let settled=0,lastErr=null,done=false;
   const timer=setTimeout(function(){if(!done){done=true;resolve({err:lastErr||new Error("竞速超时")});}},budget);
   attempts.forEach(function(p){p.then(function(r){if(!done){done=true;clearTimeout(timer);resolve(r);}},
    function(e){lastErr=e;settled++;if(settled>=attempts.length&&!done){done=true;clearTimeout(timer);resolve({err:lastErr});}});});
  });
  if(winner&&winner.html){goodHost=winner.host;if(useCache)cache[path]={t:Date.now(),html:winner.html};return winner.html;}
  let lastErr=winner&&winner.err;
  for(let i=3;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
   try{const r=await attempt(hosts[i],Math.max(700,remain));goodHost=r.host;if(useCache)cache[path]={t:Date.now(),html:r.html};return r.html;}catch(e){lastErr=e;}}
  throw lastErr||new Error("请求失败");
 }
 let lastErr=null;
 for(let i=0;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
  try{const r=await attempt(hosts[i],Math.max(700,i===0?remain:Math.min(remain,3500)));goodHost=r.host;if(useCache)cache[path]={t:Date.now(),html:r.html};return r.html;}catch(e){lastErr=e;}}
 throw lastErr||new Error("请求失败");
}
function pageSlice(all,page,stage){
 const slice=all.slice((page-1)*24,page*24);
 if(!slice.length)return page>1?emptyPage(page):diagPage(page,stage,new Error("无结果"));
 return{list:slice,page:page,pagecount:page<Math.ceil(all.length/24)?999:page,limit:24,total:all.length};
}
const PROXY_PNG="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

function parseCards(html){
 const list=[],seen={};
 const re=/<article class="film-card">([\s\S]*?)<\/article>/g;let m;
 while((m=re.exec(html))){
  const idM=/href="\/voddetail\/(\d+)\.html"/.exec(m[1]);if(!idM||seen[idM[1]])continue;
  const tM=/<h3><a[^>]*>([^<]+)<\/a>/.exec(m[1])||/alt="([^"]+?)海报"/.exec(m[1]);
  if(!tM)continue;seen[idM[1]]=1;
  const imgM=/<img[^>]+src="([^"]+)"/.exec(m[1]);
  const stM=/film-state">([^<]+)</.exec(m[1]);
  const scM=/film-score">([^<]+)</.exec(m[1]);
  list.push({vod_id:idM[1],vod_name:decode(tM[1]),vod_pic:imgM?decode(imgM[1]):"",
   vod_remarks:(scM?decode(scM[1])+" ":"")+(stM?decode(stM[1]):"")});
 }
 if(!list.length){ // 兜底: 详情链接锚点
  const re2=/href="\/voddetail\/(\d+)\.html"[^>]*>(?:<[^>]+>)*([^<]{1,60})/g;let m2;
  while((m2=re2.exec(html))){const t=decode(m2[2]);
   if(t&&!seen[m2[1]]&&!/查看详情|立即播放/.test(t)){seen[m2[1]]=1;list.push({vod_id:m2[1],vod_name:t,vod_pic:"",vod_remarks:""});}}
 }
 return list;
}
function sectionChunk(html,sec){
 const parts=html.split(/<section[^>]*aria-label="/);
 for(let i=1;i<parts.length;i++){if(parts[i].indexOf(sec+'"')===0)return parts[i];}
 return "";
}
function safeUnescape(s){try{return decodeURIComponent(s);}catch(e){try{return unescape(s);}catch(e2){return s;}}}
function b64decode(s){s=String(s).replace(/-/g,"+").replace(/_/g,"/");const chars="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";let out="",buf=0,bits=0;
 for(let i=0;i<s.length;i++){const v=chars.indexOf(s[i]);if(v<0)continue;buf=(buf<<6)|v;bits+=6;
  if(bits>=8){bits-=8;out+=String.fromCharCode((buf>>bits)&255);}}return out;}
function parseDetail(html,vid){
 const nameM=/<h1[^>]*>([^<]+)<\/h1>/.exec(html)||/<title>([^<]+?)(?:-|_)/.exec(html);
 const picM=/<img[^>]+src="([^"]+)"[^>]*alt="[^"]*海报"/.exec(html)||/property="og:image" content="([^"]+)"/.exec(html);
 const descM=/property="og:description" content="([^"]+)"/.exec(html);
 // 选集按 sid 分组, 线路名取选集区附近 tab 文本, 无则 线路N
 const groups={},order=[];
 const epRe=new RegExp('href="/vodplay/'+vid+'-(\\d+)-(\\d+)\\.html"[^>]*>([\\s\\S]{0,80}?)</a>',"g");let em;
 while((em=epRe.exec(html))){
  if(!groups[em[1]]){groups[em[1]]=[];order.push(em[1]);}
  const nm=strip(em[3]).replace(/[$#]/g," ")||("第"+em[2]+"集");
  const key=vid+"|"+em[1]+"|"+em[2];
  if(!groups[em[1]].some(function(e){return e.indexOf("$"+key)>=0;}))groups[em[1]].push(nm+"$"+key);
 }
 if(!order.length)throw new Error("详情无选集 vid="+vid);
 // 线路按网站原排版顺序+原名: 多套 tab 标记抓取, 数量对齐才用, 否则线路N
 function tabNames(){
  const pats=[
   /data-from=["']([^"']{1,24})["']/g,
   /(?:play-tab|tab-item|source-tab|line-tab|playlist-tab|from-tab|vod-from|play-from|source-name|line-name)[^>]*>(?:<[^>]+>)*([^<]{1,24})</g,
   /<a[^>]+href=["']#(?:playlist|play|from)[^"']*["'][^>]*>(?:<[^>]+>)*([^<]{1,24})</g,
   /<h[23][^>]*class=["'][^"']*(?:title|name|from|source|line)[^"']*["'][^>]*>(?:<[^>]+>)*([^<]{1,24})</g,
   /<span[^>]+class=["'][^"']*(?:from|source|line)-name[^"']*["'][^>]*>([^<]{1,24})</g];
  for(let k=0;k<pats.length;k++){const out=[];let mm;
   while((mm=pats[k].exec(html))){const t=decode(mm[1]).replace(/[$#]/g," ");
    if(t&&!/第\d+集|立即播放|查看详情/.test(t)&&out.indexOf(t)<0)out.push(t);}
   if(out.length===order.length)return out;}
  return [];
 }
 const tabs=tabNames();
 // 网站原布局: data-source-sid/name 顺序即线路顺序(抓包实证)
 const srcOrder=[],srcName={};const sre=/data-source-sid=["'](\d+)["'][^>]*data-source-name=["']([^"']+)["']/g;let sm2;
 while((sm2=sre.exec(html))){if(groups[sm2[1]]&&srcOrder.indexOf(sm2[1])<0){srcOrder.push(sm2[1]);srcName[sm2[1]]=decode(sm2[2]).replace(/[$#]/g," ");}}
 const finalOrder=srcOrder.length?srcOrder.concat(order.filter(function(x){return srcOrder.indexOf(x)<0;})):order;
 sidsByVid[vid]=finalOrder.slice();
 const lines=finalOrder.map(function(sid,i){return{name:srcName[sid]||tabs[order.indexOf(sid)]||("线路"+sid),eps:groups[sid]};});
 const seenN={};lines.forEach(function(l){if(seenN[l.name])l.name+="·备";seenN[l.name]=1;});
 return{vod_id:vid,vod_name:nameM?decode(nameM[1]):("爱美剧 "+vid),vod_pic:picM?decode(picM[1]):"",
  vod_remarks:"",vod_content:(lastPlayErr?"[上次播放失败 "+lastPlayErr+(lastPlayDiag?" | "+lastPlayDiag:"")+"] ":"")+(descM?decode(descM[1]):""),
  vod_play_from:lines.map(function(l){return l.name;}).join("$$$"),
  vod_play_url:lines.map(function(l){return l.eps.join("#");}).join("$$$")};
}
async function probeStream(url,referer,ms){
 try{
  const r=await httpFull(url,{headers:{"User-Agent":UA,"Referer":referer||goodHost+"/","Accept-Encoding":"identity"},timeout:ms||2500});
  const c=String(r.content||"");
  if(r.code>=400)return{url:url,score:1};
  if(c.indexOf("#EXTM3U")<0){
   const m3=/https?:\/\/[^"'\\ ]+\.m3u8[^"'\\ ]*/.exec(c);
   if(m3&&m3[0]!==url)return probeStream(m3[0].replace(/\\u0026/g,"&").replace(/\\\//g,"/"),referer,ms);
   return{url:url,score:/\.mp4(\?|$)/i.test(url)?4:2};
  }
  if(c.indexOf("#EXT-X-STREAM-INF")<0)return{url:url,score:5};
  const lines=c.split(/\r?\n/),vars=[];
  for(let i=0;i<lines.length;i++){
   if(lines[i].indexOf("#EXT-X-STREAM-INF")===0){
    let u="";for(let k=i+1;k<lines.length;k++){if(lines[k]&&lines[k].charAt(0)!=="#"){u=lines[k].trim();break;}}
    if(!u)continue;
    const inf=lines[i],res=/RESOLUTION=(\d+)x(\d+)/.exec(inf),cod=(/CODECS="([^"]+)"/.exec(inf)||[])[1]||"";
    const h=res?Number(res[2]):0,isAudio=!res&&!/avc1|hev1|hvc1|vp09|av01/i.test(cod);
    let score=isAudio?0:10;
    if(/avc1/i.test(cod))score+=20;else if(/hev1|hvc1/i.test(cod))score+=4;else if(res)score+=12;
    if(h>=720&&h<=1080)score+=6;else if(h>0)score+=3;
    if(/mp4a/i.test(cod))score+=2;
    let abs=u;
    if(!/^https?:\/\//i.test(abs)){const m=/^(https?:\/\/[^\/]+)(\/[^?#]*)?/.exec(url);
     abs=u.indexOf("//")===0?"https:"+u:(u.charAt(0)==="/"?m[1]+u:m[1]+(m[2]||"/").replace(/[^\/]*$/,"")+u);}
    vars.push({url:abs,score:score,cod:cod,audio:isAudio});
   }
  }
  if(!vars.length)return{url:url,score:3};
  vars.sort(function(a,b){return b.score-a.score;});
  const best=vars[0];
  if(best.audio)return{url:url,score:1};
  if(c.indexOf('#EXT-X-MEDIA:TYPE=AUDIO')>=0&&!/mp4a/i.test(best.cod))return{url:url,score:best.score};
  return{url:best.url,score:best.score};
 }catch(e){return{url:url,score:1};}
}
function normUrl(u,base){
 u=decode(String(u||"")).replace(/\\\//g,"/").replace(/\\u0026/gi,"&").replace(/\\u003d/gi,"=").trim();
 if(u.indexOf("//")===0)u="https:"+u;
 else if(u.charAt(0)==="/")u=(base||goodHost)+u;
 return u;
}
function findStream(text){
 const t=String(text||"").replace(/\\\//g,"/").replace(/\\u002f/gi,"/").replace(/\\u0026/gi,"&");
 let m=/https?:\/\/[^"'\\<>\s]+\.(?:m3u8|mp4)(?:\?[^"'\\<>\s]*)?/i.exec(t);
 if(m)return m[0];
 m=/(https?%3A%2F%2F[^"'\\<>\s]+?\.(?:m3u8|mp4)[^"'\\<>\s]*)/i.exec(t);
 if(m){try{return decodeURIComponent(m[1]);}catch(e){}}
 return "";
}
function extractPlayer(html){
 // 抓包实证: <script id="amj-player-data" type="application/json">{...encrypt:4,url:token}
 const jm=/id=["']amj-player-data["'][^>]*>([\s\S]*?)<\/script>/.exec(String(html||""));
 if(jm){try{const d=JSON.parse(jm[1]);
  if(d&&d.url)return{url:String(d.url),from:d.from||"",encrypt:Number(d.encrypt)||0,via:"amj-data"};
 }catch(e){}}
 const h=decode(html);
 const vars=["player_aaaa","player_data","MacPlayer","playerdata","play_data","vod_player","player"];
 for(let v=0;v<vars.length;v++){
  const re=new RegExp(vars[v]+"\\s*=\\s*\\{");const pm=re.exec(h);if(!pm)continue;
  const seg=h.slice(pm.index,pm.index+4000);
  const um=/["']?url["']?\s*:\s*["']([^"']*)["']/.exec(seg)||/["']?url["']?\s*:\s*([^\s,}]+)/.exec(seg);
  const fm=/["']?from["']?\s*:\s*["']([^"']*)["']/.exec(seg);
  const em=/["']?encrypt["']?\s*:\s*["']?(\d+)["']?/.exec(seg);
  if(um&&um[1]){
   let url=um[1].replace(/\\\//g,"/");const enc=em?Number(em[1]):0;
   if(enc===1)url=safeUnescape(url);else if(enc===2)url=safeUnescape(b64decode(url));
   else if(!/^https?:\/\//i.test(url)&&/^[A-Za-z0-9+/=_-]{40,}$/.test(url)){
    const d=safeUnescape(b64decode(url));if(/^https?:\/\//i.test(d))url=d;}
   return{url:normUrl(url),from:fm?fm[1]:"",encrypt:enc,via:vars[v]};
  }
 }
 // iframe / video / source / data-* 属性
 const attrPats=[/<iframe[^>]+(?:src|data-src)=["']?([^"'\s>]+)/i,
  /<(?:video|source)[^>]+src=["']?([^"'\s>]+)/i,
  /data-(?:url|play|src|video)=["']([^"']+)["']/i];
 for(let k=0;k<attrPats.length;k++){const mm=attrPats[k].exec(h);
  if(mm&&mm[1]&&!/about:blank|javascript:/i.test(mm[1]))return{url:normUrl(mm[1]),from:"",via:"attr"+k};}
 const st=findStream(h);
 if(st)return{url:st,from:"",via:"stream"};
 // base64 长串里藏直链
 const b64s=h.match(/[A-Za-z0-9+/]{60,}={0,2}/g)||[];
 for(let i=0;i<b64s.length&&i<40;i++){const d=b64decode(b64s[i]);
  const u=findStream(d);if(u)return{url:u,from:"",via:"b64"};}
 return{url:"",from:"",via:""};
}
function playDiag(html){
 const h=String(html||"");
 const title=(/<title>([^<]{0,60})/.exec(h)||[])[1]||"";
 const scripts=[];const sre=/<script[^>]+src=["']?([^"'\s>]+)/gi;let sm;
 while((sm=sre.exec(h))&&scripts.length<6)scripts.push(sm[1].replace(/^https?:\/\//,"").slice(0,50));
 return ("len="+h.length+" title="+decode(title).slice(0,40)+
  " aaaa="+(h.indexOf("player_aaaa")>=0?1:0)+" iframe="+(h.indexOf("<iframe")>=0?1:0)+
  " video="+(h.indexOf("<video")>=0?1:0)+" m3u8="+(h.indexOf("m3u8")>=0?1:0)+
  " scripts="+scripts.join(",")).replace(/</g,"‹").replace(/>/g,"›").slice(0,320);
}
async function apiPlayUrl(vid,sid,nid,deadline){
 // MacCMS provide API: vod_play_url 直给各线各集地址
 const paths=["/api.php/provide/vod/?ac=detail&ids="+vid,
  "/index.php/api.php/provide/vod/?ac=detail&ids="+vid];
 for(let i=0;i<paths.length;i++){
  try{
   const txt=await fetchPath(paths[i],Math.min(3500,Math.max(800,deadline-Date.now()-600)),false);
   const j=JSON.parse(txt);const item=j&&j.list&&j.list[0];
   if(!item||!item.vod_play_url)continue;
   const lines=String(item.vod_play_url).split("$$$");
   const froms=String(item.vod_play_from||"").split("$$$");
   // sid 是站点线路序号(1起), 与 API 线序对应
   const li=Math.min(lines.length-1,Math.max(0,(parseInt(sid)||1)-1));
   const eps=lines[li].split("#");
   const ep=eps[Math.min(eps.length-1,Math.max(0,(parseInt(nid)||1)-1))]||"";
   const u=ep.indexOf("$")>=0?ep.slice(ep.indexOf("$")+1):ep;
   if(/^https?:\/\//i.test(u))return{url:normUrl(u),from:froms[li]||"",via:"api"};
  }catch(e){}
 }
 return null;
}
async function followInner(url,referer,deadline){
 // 解析/嵌入页跟随两层挖直链
 let cur=url,ref=referer;
 for(let depth=0;depth<2;depth++){
  const inner=await fetchUrl(cur,Math.min(3200,Math.max(700,deadline-Date.now()-500)),{headers:{"Referer":ref}});
  const st=findStream(inner);if(st)return st;
  const ex=extractPlayer(inner);
  if(ex.url&&/\.m3u8|\.mp4/i.test(ex.url))return ex.url;
  if(ex.url&&ex.url!==cur){ref=cur;cur=ex.url;continue;}
  break;
 }
 return "";
}
async function resolvePlay(vid,sid,nid,deadline){
 const playPath="/vodplay/"+vid+"-"+sid+"-"+nid+".html";
 const html=await fetchPath(playPath,Math.min(6000,Math.max(1000,deadline-Date.now())),false);
 const referer=goodHost+playPath;
 let ex=extractPlayer(html);
 let url=ex.url,from=ex.from;
 // encrypt=4: url 是 token, POST /amj-play.php token= 换直链(抓包实证,响应{url,type})
 if(ex.encrypt===4||(url&&!/^https?:\/\//i.test(url)&&url.length>=40)){
  const iframeM=/<iframe[^>]+src=["']([^"']*artplayer[^"']*)["']/i.exec(html);
  const iframePath=iframeM?iframeM[1]:"/static/player/artplayer.html";
  const hosts=[goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
  for(let hi=0;hi<hosts.length&&Date.now()<deadline-700;hi++){
   try{
    const txt=await fetchUrl(hosts[hi]+"/amj-play.php",Math.min(3500,Math.max(800,deadline-Date.now()-500)),
     {method:"post",body:"token="+encodeURIComponent(url),
      headers:{"Content-Type":"application/x-www-form-urlencoded","Origin":hosts[hi],
       "Referer":hosts[hi]+(iframePath.charAt(0)==="/" ? iframePath : "/"+iframePath)}});
    const j=JSON.parse(txt);
    if(j&&j.url){url=normUrl(j.url);goodHost=hosts[hi];break;}
   }catch(e){}
  }
 }
 if(!/^https?:\/\//i.test(url)){
  const api=await apiPlayUrl(vid,sid,nid,deadline);
  if(api){url=api.url;from=api.from||from;}
 }
 if(/^https?:\/\//i.test(url)&&!/\.m3u8|\.mp4/i.test(url)){
  try{const inner=await followInner(url,referer,deadline);if(inner)url=inner;}catch(e){}
 }
 // from 签名脚本: /static/player/{from}.js 里找解析接口模板
 if(from&&!/\.m3u8|\.mp4/i.test(url)&&Date.now()<deadline-1200){
  try{
   const js=await fetchPath("/static/player/"+encodeURIComponent(from)+".js",
    Math.min(2500,Math.max(700,deadline-Date.now()-600)),false);
   const tpl=/(https?:\/\/[^"'\\ ]+(?:parse|jx|player|api)[^"'\\ ]*)/i.exec(js.replace(/\\\//g,"/"));
   if(tpl&&url){
    let pu=tpl[1];
    if(pu.indexOf("=")>0&&!/[?&]url=/.test(pu))pu=pu.replace(/=$/,"="+encodeURIComponent(url));
    else if(!/[?&]url=/.test(pu))pu+=(pu.indexOf("?")>=0?"&":"?")+"url="+encodeURIComponent(url);
    const inner=await followInner(pu,referer,deadline);if(inner)url=inner;
   }
  }catch(e){}
 }
 if(/\.m3u8|\.mp4|mime_type=video_mp4|toutiaovod\.com/i.test(url)){
  const pr=await probeStream(url,referer,Math.min(2500,Math.max(600,deadline-Date.now()-400)));
  return{url:pr.url,parse:0,score:pr.score,referer:referer};
 }
 if(/^https?:\/\//i.test(url))return{url:url,parse:1,score:1,referer:referer};
 // 最后兜底: 嗅探播放页本身(壳 WebView 同浏览器链路), 不直接失败
 lastPlayDiag=playDiag(html);
 return{url:referer,parse:1,score:0,referer:goodHost+"/",sniffPage:true};
}
const logic={
 async homeContent(){return{class:CLASSES,filters:FILTERS};},
 async homeVideoContent(){return{list:[]};},
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1),ext=parseExtend(extend);
  try{
   if(tid==="home"){
    const html=await fetchPath("/index.html",8000,true);
    const all=ext.sec?parseCards(sectionChunk(html,ext.sec)):parseCards(html);
    return pageSlice(all,page,"首页");
   }
   if(tid==="today"||tid==="rank"){
    const html=await fetchPath("/label/"+tid+".html",8000,true);
    return pageSlice(parseCards(html),page,tid);
   }
   const seg=[String(tid),ext.area||"",ext.by||"time",ext["class"]||"",ext.lang||"","","","",page>1?String(page):"","","",ext.year||""];
   const path="/vodshow/"+seg.map(function(s){return encodeURIComponent(s);}).join("-")+".html";
   const html=await fetchPath(path,8000,false);
   const list=parseCards(html);
   if(!list.length&&page===1)throw new Error("分类空列表 "+path);
   return{list:list,page:page,pagecount:list.length>=24?999:page,limit:36,total:list.length>=24?99999:list.length};
  }catch(e){return diagPage(page,"分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   if(!/^\d+$/.test(vid))throw new Error("详情id非法: "+vid);
   const html=await fetchPath("/voddetail/"+vid+".html",8000,false);
   return{list:[parseDetail(html,vid)]};
  }catch(e){const d=diagItem("详情",e);d.vod_content=d.vod_remarks;d.vod_play_from="诊断";d.vod_play_url="失败$aimeiju-diag";return{list:[d]};}
 },
 async searchContent(wd,quick,pg){
  const kw=String(wd||"").trim(),page=Math.max(1,parseInt(pg)||1);
  if(!kw)return emptyPage(page);
  const isQuick=quick===true||quick===1||quick==="1"||quick==="true";
  const seg=[kw,"","","","","","","","","",page>1?String(page):"","","",""];
  const path="/vodsearch/"+seg.map(function(s){return encodeURIComponent(s);}).join("-")+".html";
  try{
   const html=await fetchPath(path,4500,false);
   const list=parseCards(html);
   return{list:list,page:page,pagecount:list.length>=24?999:page,limit:36,total:list.length};
  }catch(e){return isQuick?emptyPage(page):diagPage(page,"搜索",e);}
 },
 async playerContent(flag,id){
  const deadline=Date.now()+9500;
  try{
   const p=String(id||"").split("|");
   if(p.length!==3)throw new Error("选集id非法: "+id);
   // 当前线探活不合格自动试其它 sid 线路, 选视频轨确认的直链
   const known=sidsByVid[p[0]]||[];const sids=[p[1]].concat(known.filter(function(x){return String(x)!==String(p[1]);}));if(!known.length)for(let i=1;i<=27;i++){if(String(i)!==String(p[1]))sids.push(String(i));}
   let best=null,lastErr=null;
   for(let i=0;i<sids.length&&Date.now()<deadline-700;i++){
    try{
     const r=await resolvePlay(p[0],sids[i],p[2],deadline);
     const cand={parse:r.parse,jx:0,url:r.url,header:{"User-Agent":UA,"Referer":r.referer||goodHost+"/"},score:r.score};
     if(!best||cand.score>best.score)best=cand;
     if(r.parse===0&&r.score>=4)break;
     if(i>=2&&best&&best.parse===0)break;
     if(i>=3&&best&&best.parse===1)break;
    }catch(e){lastErr=e;if(i===0&&Date.now()>deadline-2500)break;}
   }
   if(best){if(best.parse===1&&best.score===0)lastPlayErr="播放页无直链已转嗅探播放页";else lastPlayErr="";delete best.score;return best;}
   throw lastErr||new Error("无可用线路");
  }catch(e){lastPlayErr=errText(e);
   return{parse:0,jx:0,url:"",msg:"爱美剧播放失败(10s内): "+lastPlayErr+"，请切备用线路/换源"};}
 },
 proxy(){return[200,"image/png",PROXY_PNG,{"Cache-Control":"no-store"},1];}
};
export default dual(logic);
