/* 域名授权白名单。
 * 安全要点：只做「完全相等」或「带点分隔的子域」匹配，
 * 禁止 indexOf / 无分隔 endsWith 这类可被 evilpipygames.com、pipygames.com.evil.com 绕过的弱匹配；
 * 不提供任何 URL 参数 / 全局变量旁路开关。 */

export const DOMAIN_CONFIG = {
  allowedHosts: ["localhost", "127.0.0.1", "pipygames.com"],
  allowFileProtocol: true,      // SDK 文档允许 file:// 本地调试
  redirectUrl: "https://pipygames.com",
  redirectDelayMs: 3000,        // 未授权域名加载完成 3 秒后跳转
  debugBypass: false,           // 交付版恒为 false，且实现层不读取该值
  lockOverlayId: "domain-lock",
};

export default DOMAIN_CONFIG;
