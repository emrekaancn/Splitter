using Split.Controllers;
using Split.Services;

namespace Split.Tests;

public class IbanTests
{
    [Theory]
    [InlineData("TR33 0006 1005 1978 6457 8413 26")]
    [InlineData("tr330006100519786457841326")]
    [InlineData("DE89 3704 0044 0532 0130 00")]
    [InlineData("GB82 WEST 1234 5698 7654 32")]
    public void ValidIbans_Pass(string input)
    {
        Assert.Null(Iban.Validate(Iban.Normalize(input)));
    }

    [Theory]
    [InlineData("TR34 0006 1005 1978 6457 8413 26", "kontrol basamağı")] // tek hane değişti
    [InlineData("TR33 0006 1005 1978 6457 8413", "26 karakter")]
    [InlineData("12AB", "biçimi")]
    [InlineData("TR33-0006", "biçimi")]
    public void InvalidIbans_Fail(string input, string expectedMessagePart)
    {
        var error = Iban.Validate(Iban.Normalize(input));
        Assert.NotNull(error);
        Assert.Contains(expectedMessagePart, error);
    }

    [Fact]
    public void Format_GroupsByFour()
    {
        Assert.Equal("TR33 0006 1005 1978 6457 8413 26", Iban.Format("TR330006100519786457841326"));
    }
}

public class CalendarTests
{
    [Theory]
    [InlineData("2026-12-07", "2026-12-07")] // pazartesi
    [InlineData("2026-12-09", "2026-12-07")] // çarşamba
    [InlineData("2026-12-13", "2026-12-07")] // pazar → aynı haftanın pazartesisi (eski hata: sonraki hafta)
    [InlineData("2026-12-14", "2026-12-14")]
    public void StartOfWeek_IsMonday(string date, string expected)
    {
        Assert.Equal(DateTime.Parse(expected), ActivityController.StartOfWeek(DateTime.Parse(date)));
    }
}
