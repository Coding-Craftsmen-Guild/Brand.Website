using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Brand.Core.Services;

public interface IRevalidationService
{
    Task RevalidateAsync(CancellationToken cancellationToken = default);
}

// Tells the Next.js front end that Umbraco data changed, so its fetch cache drops
// everything tagged `umbraco`. Failures are logged, never thrown: an unreachable
// front end must not break a save in the backoffice. The cache then expires on its
// normal revalidate interval instead.
public sealed class RevalidationService(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<RevalidationService> logger
) : IRevalidationService
{
    public async Task RevalidateAsync(CancellationToken cancellationToken = default)
    {
        var url = configuration["Headless:RevalidateUrl"];
        var secret = configuration["Headless:Secret"];
        if (string.IsNullOrEmpty(url) || string.IsNullOrEmpty(secret))
        {
            return;
        }

        try
        {
            using var client = httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(3);
            using var request = new HttpRequestMessage(HttpMethod.Post, url);
            request.Headers.Add("x-revalidate-secret", secret);
            using var response = await client.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning(
                    "Front-end revalidation returned {StatusCode}",
                    (int)response.StatusCode
                );
            }
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
        {
            logger.LogWarning(e, "Front-end revalidation failed");
        }
    }
}
