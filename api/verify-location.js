// 觅境 · 地图核验云插件
module.exports = async function handler(req, res) {
  const params = req.method === "POST" ? req.body : req.query;
  const { keywords, city } = params || {};

  if (!keywords || String(keywords).trim() === "") {
    res.status(400).json({
      verified: false,
      message: "缺少 keywords 参数，请传入氛围关键词，例如“海边 落日 松弛感”",
      results: [],
    });
    return;
  }

  const AMAP_KEY = process.env.AMAP_KEY;
  if (!AMAP_KEY) {
    res.status(500).json({
      verified: false,
      message: "服务端未配置 AMAP_KEY，请在部署平台的环境变量中设置高德地图 Web服务 API Key",
      results: [],
    });
    return;
  }

  const cleanedKeywords = String(keywords).replace(/[,，、]/g, " ").trim();

  const url = new URL("https://restapi.amap.com/v3/place/text");
  url.searchParams.set("key", AMAP_KEY);
  url.searchParams.set("keywords", cleanedKeywords);
  url.searchParams.set("offset", "6");
  url.searchParams.set("page", "1");
  url.searchParams.set("extensions", "all");
  if (city) url.searchParams.set("city", String(city));

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);

    const resp = await fetch(url.toString(), { signal: controller.signal });
    clearTimeout(timeout);
    const data = await resp.json();

    if (data.status !== "1") {
      res.status(200).json({
        verified: false,
        message: `高德地图接口返回异常：${data.info || "未知错误"}`,
        results: [],
      });
      return;
    }

    const pois = Array.isArray(data.pois) ? data.pois : [];

    if (pois.length === 0) {
      res.status(200).json({
        verified: false,
        message: "未搜索到与该氛围关键词匹配的真实地点，请勿虚构地名或坐标，可请用户补充更多细节后重试。",
        results: [],
      });
      return;
    }

    const results = pois.slice(0, 6).map((poi) => ({
      name: poi.name,
      address: poi.address || poi.pname + poi.cityname + poi.adname,
      location: poi.location,
      type: poi.type,
      tel: poi.tel || "",
      rating: (poi.biz_ext && poi.biz_ext.rating) || null,
      photo: poi.photos && poi.photos[0] ? poi.photos[0].url : null,
    }));

    res.status(200).json({
      verified: true,
      message: `已核验到 ${results.length} 个与"${cleanedKeywords}"氛围匹配的真实地点`,
      results,
    });
  } catch (err) {
    const isAbort = err.name === "AbortError";
    res.status(200).json({
      verified: false,
      message: isAbort ? "地图接口查询超时，请稍后重试" : `查询出错：${err.message}`,
      results: [],
    });
  }
};
